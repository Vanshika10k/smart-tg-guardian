const router = require('express').Router();
const { z } = require('zod');
const { authenticate, authorize } = require('../middleware/auth');
const asyncHandler = require('../utils/asyncHandler');
const HttpError = require('../utils/HttpError');
const { oid } = require('../utils/validate');
const Portfolio = require('../models/StudentPortfolio');
const Student = require('../models/Student');
const { canAccessStudent } = require('../services/scope');

router.use(authenticate);
router.get('/', asyncHandler(async (req, res) => {
  let sid = req.query.studentId;
  if (req.user.role === 'student') sid = (await Student.findOne({ user: req.user._id }))?.id;
  if (!sid) throw new HttpError(400, 'studentId is required');
  if (!(await canAccessStudent(req.user, sid))) throw new HttpError(403, 'You cannot access this student');
  res.json({ success: true, data: await Portfolio.find({ student: sid }).sort('-date') });
}));
const body = z.object({ type: z.enum(['project', 'achievement', 'certificate', 'activity']), title: z.string().min(2).max(200), description: z.string().max(2000).optional(), date: z.coerce.date().optional(), link: z.string().url().optional() });
router.post('/', authorize('student'), asyncHandler(async (req, res) => {
  const st = await Student.findOne({ user: req.user._id });
  res.status(201).json({ success: true, data: await Portfolio.create({ ...body.parse(req.body), student: st._id }) });
}));
router.delete('/:id', authorize('student'), asyncHandler(async (req, res) => {
  const st = await Student.findOne({ user: req.user._id });
  const r = await Portfolio.deleteOne({ _id: req.params.id, student: st._id });
  if (!r.deletedCount) throw new HttpError(404, 'Not found');
  res.json({ success: true });
}));
module.exports = router;
