const router = require('express').Router();
const { z } = require('zod');
const { authenticate } = require('../middleware/auth');
const asyncHandler = require('../utils/asyncHandler');
const HttpError = require('../utils/HttpError');
const { oid } = require('../utils/validate');
const Student = require('../models/Student'), Attendance = require('../models/Attendance'), Marks = require('../models/Marks'), Leave = require('../models/LeaveApplication');
const Class = require('../models/Class'), Subject = require('../models/Subject'), Department = require('../models/Department'), Mentoring = require('../models/MentoringSession');
const { studentFilter, canAccessStudent, bulkClassAccess, teaches, classIdsFor } = require('../services/scope');
const { riskFor, cfg } = require('../services/risk');
const { calc } = require('../services/marksCalc');
const { sendReport } = require('../services/reportOutput');

router.use(authenticate);
const fmt = z.enum(['json', 'xlsx', 'pdf']).default('json');
const C = (header, key, width) => ({ header, key, width });
const STU = [C('USN', 'usn', 16), C('Name', 'name', 26)];
const pct = (p, t) => (t ? +(100 * p / t).toFixed(1) : null);
const deny = () => { throw new HttpError(403, 'You do not have access to this report'); };
const staff = (u, ...r) => { if (!r.includes(u.role)) deny(); };

async function classAccess(user, classId, subjectId) {
  if (user.role === 'subject_teacher') { if (!subjectId || !(await teaches(user, subjectId, classId))) deny(); }
  else if (!(await bulkClassAccess(user, classId))) deny();
}

router.get('/:type', asyncHandler(async (req, res) => {
  const q = z.object({ format: fmt, classId: oid.optional(), subjectId: oid.optional(), studentId: oid.optional(), threshold: z.coerce.number().optional() }).parse(req.query);
  const u = req.user;
  let title, columns, rows;

  switch (req.params.type) {
    case 'attendance': {
      staff(u, 'subject_teacher', 'class_incharge', 'dept_admin', 'admin');
      if (!q.classId) throw new HttpError(400, 'classId is required');
      await classAccess(u, q.classId, q.subjectId);
      const match = { class: q.classId }; if (q.subjectId) match.subject = q.subjectId;
      const agg = await Attendance.aggregate([{ $match: { ...match, class: new (require('mongoose').Types.ObjectId)(q.classId), ...(q.subjectId ? { subject: new (require('mongoose').Types.ObjectId)(q.subjectId) } : {}) } },
        { $group: { _id: { s: '$student', sub: '$subject' }, total: { $sum: 1 }, present: { $sum: { $cond: [{ $in: ['$status', ['present', 'late']] }, 1, 0] } } } }]);
      const [studs, subs] = await Promise.all([Student.find({ class: q.classId, active: true }).populate('user', 'name').sort('usn'), Subject.find({ _id: { $in: agg.map(a => a._id.sub) } })]);
      const sm = new Map(subs.map(s => [s.id, s]));
      title = 'Subject-wise Attendance'; columns = [...STU, C('Subject', 'subject'), C('Total', 'total', 10), C('Present', 'present', 10), C('Percentage', 'percentage', 12)];
      rows = studs.flatMap(s => { const mine = agg.filter(a => String(a._id.s) === s.id); return mine.length ? mine.map(a => ({ usn: s.usn, name: s.user.name, subject: sm.get(String(a._id.sub))?.code, total: a.total, present: a.present, percentage: pct(a.present, a.total) })) : [{ usn: s.usn, name: s.user.name, subject: '-', total: 0, present: 0, percentage: null }]; });
      break;
    }
    case 'marks': {
      staff(u, 'subject_teacher', 'class_incharge', 'dept_admin', 'admin');
      if (!q.classId || !q.subjectId) throw new HttpError(400, 'classId and subjectId are required');
      await classAccess(u, q.classId, q.subjectId);
      const [subject, studs, marks] = await Promise.all([Subject.findById(q.subjectId), Student.find({ class: q.classId, active: true }).populate('user', 'name').sort('usn'), Marks.find({ class: q.classId, subject: q.subjectId })]);
      const m = new Map(marks.map(x => [String(x.student), x]));
      title = `Marks ${subject.code}`; columns = [...STU, C('CA1', 'ca1', 8), C('CA2', 'ca2', 8), C('TA', 'ta', 8), C('End Sem', 'endSem', 10), C('Total', 'total', 8), C('Max', 'max', 8), C('%', 'percent', 8)];
      rows = studs.map(s => { const x = m.get(s.id); return { usn: s.usn, name: s.user.name, ca1: x?.ca1, ca2: x?.ca2, ta: x?.ta, endSem: x?.endSem, ...(x ? calc(x, subject.maxMarks) : {}) }; });
      break;
    }
    case 'low-attendance': {
      staff(u, 'class_incharge', 'dept_admin', 'admin', 'tg', 'subject_teacher');
      const th = q.threshold || cfg().attendanceMin;
      const f = { ...(await studentFilter(u)), active: true }; if (q.classId) f.class = q.classId;
      const studs = await Student.find(f).populate('user', 'name').populate('class', 'name division').sort('usn');
      const risk = await riskFor(studs.map(s => s.id));
      title = `Low Attendance below ${th}%`; columns = [...STU, C('Class', 'class'), C('Attendance %', 'attendance', 14)];
      rows = studs.filter(s => { const a = risk.get(s.id).attendance; return a !== null && a < th; }).map(s => ({ usn: s.usn, name: s.user.name, class: `${s.class.name} ${s.class.division}`, attendance: risk.get(s.id).attendance }));
      break;
    }
    case 'leaves': {
      staff(u, 'class_incharge', 'dept_admin', 'admin');
      const ids = await classIdsFor(u);
      const ls = await Leave.find(ids === null ? {} : { class: { $in: ids } }).populate({ path: 'student', populate: { path: 'user', select: 'name' } }).sort('-createdAt');
      title = 'Leave Applications'; columns = [C('USN', 'usn'), C('Name', 'name', 26), C('From', 'from'), C('To', 'to'), C('Reason', 'reason', 40), C('Status', 'status'), C('Remarks', 'remarks', 30)];
      rows = ls.map(l => ({ usn: l.student.usn, name: l.student.user.name, from: l.fromDate.toISOString().slice(0, 10), to: l.toDate.toISOString().slice(0, 10), reason: l.reason, status: l.status, remarks: l.remarks }));
      break;
    }
    case 'student': {
      if (!q.studentId) throw new HttpError(400, 'studentId is required');
      if (!(await canAccessStudent(u, q.studentId))) deny();
      const [s, marks, risk] = await Promise.all([Student.findById(q.studentId).populate('user', 'name'), Marks.find({ student: q.studentId }).populate('subject', 'code name maxMarks'), riskFor([q.studentId])]);
      const r = risk.get(q.studentId);
      title = `Academic Report ${s.usn}`; columns = [C('Subject', 'subject', 28), C('CA1', 'ca1', 8), C('CA2', 'ca2', 8), C('TA', 'ta', 8), C('End Sem', 'endSem', 10), C('Total', 'total', 8), C('%', 'percent', 8)];
      rows = marks.map(m => ({ subject: `${m.subject.code} ${m.subject.name}`, ca1: m.ca1, ca2: m.ca2, ta: m.ta, endSem: m.endSem, ...calc(m, m.subject.maxMarks) }));
      rows.push({ subject: `Overall attendance: ${r.attendance ?? 'n/a'}%`, percent: r.avgMarks }); r.flags.forEach(f => rows.push({ subject: `Flag: ${f.message}` }));
      break;
    }
    case 'progress': {
      staff(u, 'tg', 'class_incharge', 'dept_admin', 'admin');
      const studs = await Student.find({ ...(await studentFilter(u)), active: true }).populate('user', 'name').populate('class', 'name division').sort('usn');
      const [risk, sessions] = await Promise.all([riskFor(studs.map(s => s.id)), Mentoring.aggregate([{ $match: { status: 'completed' } }, { $group: { _id: '$student', n: { $sum: 1 } } }])]);
      const sc = new Map(sessions.map(x => [String(x._id), x.n]));
      title = 'Student Progress'; columns = [...STU, C('Class', 'class'), C('Attendance %', 'attendance', 14), C('Avg Marks %', 'avg', 14), C('Sessions', 'sessions', 10), C('Risk indicators', 'flags', 60)];
      rows = studs.map(s => { const r = risk.get(s.id); return { usn: s.usn, name: s.user.name, class: `${s.class.name} ${s.class.division}`, attendance: r.attendance, avg: r.avgMarks, sessions: sc.get(s.id) || 0, flags: r.flags.map(f => f.message).join('; ') }; });
      break;
    }
    case 'department': case 'institution': {
      const inst = req.params.type === 'institution';
      staff(u, ...(inst ? ['admin'] : ['admin', 'dept_admin']));
      const cf = inst ? {} : { department: u.role === 'admin' && q.classId ? undefined : u.department };
      const classes = await Class.find(inst || u.role === 'admin' ? {} : { department: u.department }).populate('department', 'code');
      title = inst ? 'Institution Report' : 'Department Report'; columns = [C('Department', 'dept', 12), C('Class', 'class', 22), C('Students', 'students', 10), C('Attendance %', 'attendance', 14), C('Avg Marks %', 'avg', 14), C('At risk', 'atRisk', 10)];
      rows = [];
      for (const c of classes) {
        const ids = await Student.find({ class: c._id, active: true }).distinct('_id');
        const risk = await riskFor(ids.map(String)); const v = [...risk.values()];
        const avg = a => { const x = a.filter(n => n != null); return x.length ? +(x.reduce((p, n) => p + n, 0) / x.length).toFixed(1) : null; };
        rows.push({ dept: c.department.code, class: `${c.name} ${c.division}`, students: ids.length, attendance: avg(v.map(r => r.attendance)), avg: avg(v.map(r => r.avgMarks)), atRisk: v.filter(r => r.atRisk).length });
      }
      void cf; break;
    }
    default: throw new HttpError(404, 'Unknown report type');
  }
  await sendReport(res, q.format, title, columns, rows);
}));
module.exports = router;
