const router = require('express').Router();
const mongoose = require('mongoose');
const { z } = require('zod');
const { authenticate, authorize } = require('../middleware/auth');
const asyncHandler = require('../utils/asyncHandler');
const HttpError = require('../utils/HttpError');
const { oid } = require('../utils/validate');
const Attendance = require('../models/Attendance');
const Student = require('../models/Student');
const { teaches, canAccessStudent, bulkClassAccess } = require('../services/scope');
const { applyAttendance } = require('../services/attendanceService');
const { riskFor } = require('../services/risk');
const audit = require('../services/audit');

router.use(authenticate);
const markSchema = z.object({
  classId: oid, subjectId: oid, date: z.coerce.date(), session: z.number().int().min(1).default(1),
  records: z.array(z.object({ studentId: oid, status: z.enum(['present', 'absent', 'late']) })).min(1),
});

router.post('/', authorize('subject_teacher'), asyncHandler(async (req, res) => {
  const b = markSchema.parse(req.body);
  if (!(await teaches(req.user, b.subjectId, b.classId))) throw new HttpError(403, 'You are not assigned to this subject and class');
  const r = await applyAttendance(req.user, b, b.records);
  audit(req.user, 'attendance.save', 'Class', b.classId, { subject: b.subjectId, date: b.date, ...r });
  res.status(201).json({ success: true, ...r });
}));

// Roster for a class/subject/date with already-saved statuses (to edit).
router.get('/roster', authorize('subject_teacher', 'class_incharge', 'dept_admin', 'admin'), asyncHandler(async (req, res) => {
  const q = z.object({ classId: oid, subjectId: oid, date: z.coerce.date(), session: z.coerce.number().default(1) }).parse(req.query);
  const ok = req.user.role === 'subject_teacher' ? await teaches(req.user, q.subjectId, q.classId) : await bulkClassAccess(req.user, q.classId);
  if (!ok) throw new HttpError(403, 'You cannot access this class/subject');
  const students = await Student.find({ class: q.classId, active: true }).populate('user', 'name').sort('usn');
  const saved = await Attendance.find({ class: q.classId, subject: q.subjectId, date: q.date, session: q.session });
  const m = new Map(saved.map(a => [String(a.student), a.status]));
  res.json({ success: true, data: students.map(s => ({ studentId: s.id, usn: s.usn, name: s.user.name, status: m.get(s.id) || null })), alreadyMarked: saved.length > 0 });
}));

// Per-subject attendance for one student (students see their own; staff by scope).
router.get('/summary/:studentId', asyncHandler(async (req, res) => {
  if (!(await canAccessStudent(req.user, req.params.studentId))) throw new HttpError(403, 'You cannot access this student');
  const rows = await Attendance.aggregate([
    { $match: { student: new mongoose.Types.ObjectId(req.params.studentId) } },
    { $group: { _id: '$subject', total: { $sum: 1 }, present: { $sum: { $cond: [{ $in: ['$status', ['present', 'late']] }, 1, 0] } } } },
    { $lookup: { from: 'subjects', localField: '_id', foreignField: '_id', as: 'subject' } }, { $unwind: '$subject' },
  ]);
  const data = rows.map(r => ({ subjectId: r._id, code: r.subject.code, subject: r.subject.name, total: r.total, present: r.present, percentage: +(100 * r.present / r.total).toFixed(1) }));
  const T = data.reduce((a, r) => a + r.total, 0), P = data.reduce((a, r) => a + r.present, 0);
  res.json({ success: true, data, overall: T ? +(100 * P / T).toFixed(1) : null });
}));

// Class overview (in-charge / dept / admin / assigned teacher).
router.get('/class/:classId', authorize('subject_teacher', 'class_incharge', 'dept_admin', 'admin'), asyncHandler(async (req, res) => {
  if (!(await bulkClassAccess(req.user, req.params.classId))) throw new HttpError(403, 'You cannot access this class');
  const students = await Student.find({ class: req.params.classId, active: true }).populate('user', 'name').sort('usn');
  const risk = await riskFor(students.map(s => s.id));
  res.json({ success: true, data: students.map(s => ({ studentId: s.id, usn: s.usn, name: s.user.name, attendance: risk.get(s.id).attendance, low: risk.get(s.id).flags.some(f => f.code === 'LOW_ATTENDANCE') })) });
}));
module.exports = router;
