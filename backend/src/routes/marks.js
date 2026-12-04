const router = require('express').Router();
const { z } = require('zod');
const { authenticate, authorize } = require('../middleware/auth');
const asyncHandler = require('../utils/asyncHandler');
const HttpError = require('../utils/HttpError');
const { oid } = require('../utils/validate');
const Marks = require('../models/Marks');
const Student = require('../models/Student');
const Subject = require('../models/Subject');
const { teaches, canAccessStudent, bulkClassAccess } = require('../services/scope');
const { applyMarks } = require('../services/marksService');
const { calc } = require('../services/marksCalc');
const audit = require('../services/audit');

router.use(authenticate);
const num = z.number().min(0).nullable().optional();
const saveSchema = z.object({ classId: oid, subjectId: oid, records: z.array(z.object({ studentId: oid, ca1: num, ca2: num, ta: num, endSem: num })).min(1) });

router.post('/', authorize('subject_teacher'), asyncHandler(async (req, res) => {
  const b = saveSchema.parse(req.body);
  if (!(await teaches(req.user, b.subjectId, b.classId))) throw new HttpError(403, 'You are not assigned to this subject and class');
  const r = await applyMarks(req.user, b.classId, b.subjectId, b.records, true);
  if (r.errors.length) return res.status(400).json({ success: false, message: 'Some marks are invalid; nothing was saved', errors: r.errors });
  audit(req.user, 'marks.save', 'Class', b.classId, { subject: b.subjectId, saved: r.saved });
  res.status(201).json({ success: true, saved: r.saved });
}));

router.get('/class', authorize('subject_teacher', 'class_incharge', 'dept_admin', 'admin'), asyncHandler(async (req, res) => {
  const q = z.object({ classId: oid, subjectId: oid }).parse(req.query);
  const ok = req.user.role === 'subject_teacher' ? await teaches(req.user, q.subjectId, q.classId) : await bulkClassAccess(req.user, q.classId);
  if (!ok) throw new HttpError(403, 'You cannot access this class/subject');
  const [subject, students, marks] = await Promise.all([Subject.findById(q.subjectId), Student.find({ class: q.classId, active: true }).populate('user', 'name').sort('usn'), Marks.find({ class: q.classId, subject: q.subjectId })]);
  const m = new Map(marks.map(x => [String(x.student), x]));
  res.json({ success: true, maxMarks: subject.maxMarks, data: students.map(s => { const x = m.get(s.id) || {}; return { studentId: s.id, usn: s.usn, name: s.user.name, ca1: x.ca1 ?? null, ca2: x.ca2 ?? null, ta: x.ta ?? null, endSem: x.endSem ?? null, ...(x._id ? calc(x, subject.maxMarks) : {}) }; }) });
}));

router.get('/student/:studentId', asyncHandler(async (req, res) => {
  if (!(await canAccessStudent(req.user, req.params.studentId))) throw new HttpError(403, 'You cannot access this student');
  const rows = await Marks.find({ student: req.params.studentId }).populate('subject', 'code name maxMarks');
  res.json({ success: true, data: rows.map(r => ({ subjectId: r.subject.id, code: r.subject.code, subject: r.subject.name, maxMarks: r.subject.maxMarks, ca1: r.ca1 ?? null, ca2: r.ca2 ?? null, ta: r.ta ?? null, endSem: r.endSem ?? null, ...calc(r, r.subject.maxMarks) })) });
}));
module.exports = router;
