const router = require('express').Router();
const mongoose = require('mongoose');
const { authenticate } = require('../middleware/auth');
const asyncHandler = require('../utils/asyncHandler');
const Student = require('../models/Student'), User = require('../models/User'), Class = require('../models/Class'), Department = require('../models/Department');
const Attendance = require('../models/Attendance'), Marks = require('../models/Marks'), Leave = require('../models/LeaveApplication');
const Mentoring = require('../models/MentoringSession'), Announcement = require('../models/Announcement'), AuditLog = require('../models/AuditLog');
const TA = require('../models/TeacherAssignment'), Timetable = require('../models/Timetable');
const { studentFilter, classIdsFor, announcementFilter } = require('../services/scope');
const { riskFor } = require('../services/risk');
const { calc } = require('../services/marksCalc');

router.use(authenticate);
const pct = (p, t) => (t ? +(100 * p / t).toFixed(1) : null);

async function attendanceByClass(classIds) {
  const rows = await Attendance.aggregate([
    { $match: classIds ? { class: { $in: classIds } } : {} },
    { $group: { _id: '$class', total: { $sum: 1 }, present: { $sum: { $cond: [{ $in: ['$status', ['present', 'late']] }, 1, 0] } } } },
    { $lookup: { from: 'classes', localField: '_id', foreignField: '_id', as: 'c' } }, { $unwind: '$c' },
  ]);
  return rows.map(r => ({ name: `${r.c.name} ${r.c.division}`, percentage: pct(r.present, r.total) }));
}
async function marksByClass(classIds) {
  const marks = await Marks.find(classIds ? { class: { $in: classIds } } : {}).populate('subject', 'maxMarks').populate('class', 'name division');
  const m = new Map();
  for (const x of marks) { const p = calc(x, x.subject.maxMarks).percent; if (p == null) continue; const k = `${x.class.name} ${x.class.division}`; const e = m.get(k) || { s: 0, n: 0 }; e.s += p; e.n++; m.set(k, e); }
  return [...m].map(([name, e]) => ({ name, average: +(e.s / e.n).toFixed(1) }));
}
async function riskSummary(studentIds, limit = 8) {
  const risk = await riskFor(studentIds.map(String));
  const flagged = [...risk].filter(([, r]) => r.atRisk);
  const students = await Student.find({ _id: { $in: flagged.map(([id]) => id) } }).populate('user', 'name');
  const nm = new Map(students.map(s => [s.id, s]));
  return { count: flagged.length, list: flagged.slice(0, limit).map(([id, r]) => ({ studentId: id, name: nm.get(id)?.user.name, usn: nm.get(id)?.usn, attendance: r.attendance, avgMarks: r.avgMarks, flags: r.flags })), risk };
}

router.get('/', asyncHandler(async (req, res) => {
  const u = req.user, role = u.role;
  const sf = await studentFilter(u);
  const classIds = await classIdsFor(u);
  const notices = await Announcement.find(await announcementFilter(u)).populate('author', 'name').sort('-createdAt').limit(5);
  let data = {};

  if (role === 'admin' || role === 'dept_admin') {
    const dept = role === 'dept_admin' ? { department: u.department } : {};
    const stu = await Student.find({ ...sf, active: true }).distinct('_id');
    const r = await riskSummary(stu);
    const [students, teachers, tgs, classes, departments, ab, mb, pendingLeaves] = await Promise.all([
      Student.countDocuments({ ...sf, active: true }), User.countDocuments({ ...dept, role: 'subject_teacher', active: true }), User.countDocuments({ ...dept, role: 'tg', active: true }),
      Class.countDocuments({ ...dept, active: true }), role === 'admin' ? Department.countDocuments({ active: true }) : 1, attendanceByClass(classIds), marksByClass(classIds),
      Leave.countDocuments({ status: 'pending', ...(classIds ? { class: { $in: classIds } } : {}) }),
    ]);
    data = { kpis: { students, teachers, tgs, classes, departments, atRisk: r.count, pendingLeaves }, attendanceByClass: ab, marksByClass: mb, atRisk: r.list,
      recentActivity: role === 'admin' ? await AuditLog.find().populate('actor', 'name').sort('-createdAt').limit(8) : [] };
  }

  if (role === 'class_incharge') {
    const stu = await Student.find({ ...sf, active: true }).populate('user', 'name');
    const r = await riskSummary(stu.map(s => s.id));
    const pending = await Leave.find({ status: 'pending', class: { $in: classIds } }).populate({ path: 'student', populate: { path: 'user', select: 'name' } }).sort('createdAt').limit(8);
    const low = stu.map(s => ({ studentId: s.id, name: s.user.name, usn: s.usn, attendance: r.risk.get(s.id).attendance })).filter(x => x.attendance !== null && x.attendance < (+process.env.RISK_ATTENDANCE_MIN || 75));
    data = { kpis: { classStrength: stu.length, classes: classIds.length, pendingLeaves: await Leave.countDocuments({ status: 'pending', class: { $in: classIds } }), lowAttendance: low.length, atRisk: r.count },
      pendingLeaves: pending, lowAttendance: low.slice(0, 8), atRisk: r.list, attendanceByClass: await attendanceByClass(classIds), marksByClass: await marksByClass(classIds) };
  }

  if (role === 'tg') {
    const stu = await Student.find({ ...sf, active: true }).distinct('_id');
    const r = await riskSummary(stu);
    const upcoming = await Mentoring.find({ tg: u._id, status: 'scheduled', scheduledAt: { $gte: new Date() } }).populate({ path: 'student', select: 'usn user', populate: { path: 'user', select: 'name' } }).sort('scheduledAt').limit(5);
    const open = await Mentoring.find({ tg: u._id, 'followUps.done': false }).populate({ path: 'student', select: 'usn user', populate: { path: 'user', select: 'name' } }).limit(20);
    const pendingFollowUps = open.flatMap(s => s.followUps.filter(f => !f.done).map(f => ({ sessionId: s.id, student: s.student?.user?.name, action: f.action, due: f.due })));
    const att = [...r.risk.values()].map(x => x.attendance).filter(x => x != null);
    data = { kpis: { assigned: stu.length, atRisk: r.count, upcomingMeetings: upcoming.length, pendingFollowUps: pendingFollowUps.length, completedSessions: await Mentoring.countDocuments({ tg: u._id, status: 'completed' }) },
      atRisk: r.list, upcoming, pendingFollowUps: pendingFollowUps.slice(0, 8),
      attendanceDistribution: [['<60', 0, 60], ['60-75', 60, 75], ['75-90', 75, 90], ['90+', 90, 101]].map(([name, lo, hi]) => ({ name, students: att.filter(a => a >= lo && a < hi).length })) };
  }

  if (role === 'subject_teacher') {
    const as = await TA.find({ teacher: u._id }).populate('subject', 'code name maxMarks').populate('class', 'name division');
    const items = await Promise.all(as.map(async a => {
      const [strength, sessions, marks, att] = await Promise.all([Student.countDocuments({ class: a.class._id, active: true }),
        Attendance.aggregate([{ $match: { class: a.class._id, subject: a.subject._id } }, { $group: { _id: { d: '$date', s: '$session' } } }, { $count: 'n' }]),
        Marks.find({ class: a.class._id, subject: a.subject._id }),
        Attendance.aggregate([{ $match: { class: a.class._id, subject: a.subject._id } }, { $group: { _id: null, t: { $sum: 1 }, p: { $sum: { $cond: [{ $in: ['$status', ['present', 'late']] }, 1, 0] } } } }])]);
      const ps = marks.map(m => calc(m, a.subject.maxMarks).percent).filter(x => x != null);
      return { assignmentId: a.id, classId: a.class.id, subjectId: a.subject.id, label: `${a.subject.code} - ${a.class.name} ${a.class.division}`, strength, sessionsMarked: sessions[0]?.n || 0, marksEntered: marks.length, averageMarks: ps.length ? +(ps.reduce((x, y) => x + y, 0) / ps.length).toFixed(1) : null, attendance: att[0] ? pct(att[0].p, att[0].t) : null };
    }));
    data = { kpis: { assignments: items.length, students: items.reduce((x, i) => x + i.strength, 0), sessionsMarked: items.reduce((x, i) => x + i.sessionsMarked, 0), marksEntered: items.reduce((x, i) => x + i.marksEntered, 0) }, assignments: items };
  }

  if (role === 'student') {
    const s = await Student.findOne({ user: u._id }).populate('tg', 'name email phone').populate({ path: 'class', populate: { path: 'inCharge', select: 'name email' } });
    const [att, marks, leaves, upcoming, tt] = await Promise.all([
      Attendance.aggregate([{ $match: { student: s._id } }, { $group: { _id: '$subject', t: { $sum: 1 }, p: { $sum: { $cond: [{ $in: ['$status', ['present', 'late']] }, 1, 0] } } } }, { $lookup: { from: 'subjects', localField: '_id', foreignField: '_id', as: 's' } }, { $unwind: '$s' }]),
      Marks.find({ student: s._id }).populate('subject', 'code name maxMarks'),
      Leave.find({ student: s._id }).sort('-createdAt').limit(5),
      Mentoring.find({ student: s._id, status: 'scheduled', scheduledAt: { $gte: new Date() } }).populate('tg', 'name').sort('scheduledAt').limit(3),
      Timetable.find({ class: s.class._id, day: new Date().getDay() || 7 }).populate('subject', 'code name').sort('startTime'),
    ]);
    const T = att.reduce((x, r) => x + r.t, 0), P = att.reduce((x, r) => x + r.p, 0);
    data = { kpis: { attendance: pct(P, T) }, attendanceBySubject: att.map(r => ({ name: r.s.code, percentage: pct(r.p, r.t) })), marks: marks.map(m => ({ name: m.subject.code, ...calc(m, m.subject.maxMarks) })),
      leaves, upcomingMeetings: upcoming, todaysTimetable: tt, tg: s.tg, inCharge: s.class.inCharge };
  }
  res.json({ success: true, role, data: { ...data, notices } });
}));
module.exports = router;
