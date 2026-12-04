const router = require('express').Router();
const { z } = require('zod');
const { authenticate, authorize } = require('../middleware/auth');
const asyncHandler = require('../utils/asyncHandler');
const HttpError = require('../utils/HttpError');
const { oid } = require('../utils/validate');
const TA = require('../models/TeacherAssignment');
const User = require('../models/User');
const Class = require('../models/Class');
const Subject = require('../models/Subject');
const { classIdsFor } = require('../services/scope');
const audit = require('../services/audit');
const notify = require('../services/notify');

router.use(authenticate);
router.get('/', authorize('admin', 'dept_admin', 'subject_teacher', 'class_incharge'), asyncHandler(async (req, res) => {
  const ids = await classIdsFor(req.user);
  const f = ids === null ? {} : { class: { $in: ids } };
  if (req.user.role === 'subject_teacher') f.teacher = req.user._id;
  res.json({ success: true, data: await TA.find(f).populate('teacher', 'name email').populate('subject', 'code name maxMarks').populate('class', 'name division semester') });
}));
router.post('/', authorize('admin', 'dept_admin'), asyncHandler(async (req, res) => {
  const b = z.object({ teacher: oid, subject: oid, class: oid }).parse(req.body);
  const [t, c, s] = await Promise.all([User.findOne({ _id: b.teacher, role: 'subject_teacher', active: true }), Class.findById(b.class), Subject.findById(b.subject)]);
  if (!t) throw new HttpError(400, 'Teacher must be an active subject_teacher user');
  if (!c || !s) throw new HttpError(400, 'Class or subject not found');
  if (String(c.department) !== String(s.department)) throw new HttpError(400, 'Subject and class belong to different departments');
  if (req.user.role === 'dept_admin' && String(c.department) !== String(req.user.department)) throw new HttpError(403, 'You can only manage your own department');
  const a = await TA.findOneAndUpdate({ subject: b.subject, class: b.class }, { teacher: b.teacher }, { upsert: true, new: true, setDefaultsOnInsert: true });
  audit(req.user, 'assignment.set', 'TeacherAssignment', a._id, b);
  notify(b.teacher, 'New teaching assignment', `${s.code} - ${c.name}`, '/assignments');
  res.status(201).json({ success: true, data: a });
}));
router.delete('/:id', authorize('admin', 'dept_admin'), asyncHandler(async (req, res) => {
  const a = await TA.findById(req.params.id).populate('class', 'department');
  if (!a) throw new HttpError(404, 'Assignment not found');
  if (req.user.role === 'dept_admin' && String(a.class.department) !== String(req.user.department)) throw new HttpError(403, 'You can only manage your own department');
  await a.deleteOne(); audit(req.user, 'assignment.delete', 'TeacherAssignment', a._id);
  res.json({ success: true });
}));
module.exports = router;
