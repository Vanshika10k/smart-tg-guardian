const router = require('express').Router();
const { z } = require('zod');
const { authenticate, authorize } = require('../middleware/auth');
const asyncHandler = require('../utils/asyncHandler');
const HttpError = require('../utils/HttpError');
const { oid } = require('../utils/validate');
const Subject = require('../models/Subject');
const audit = require('../services/audit');

router.use(authenticate);
router.get('/', asyncHandler(async (req, res) => {
  const f = {};
  if (req.user.role === 'admin') { if (req.query.department) f.department = req.query.department; } else f.department = req.user.department;
  res.json({ success: true, data: await Subject.find(f).populate('department', 'code').sort('code') });
}));
const mm = z.object({ ca1: z.number().min(0), ca2: z.number().min(0), ta: z.number().min(0), endSem: z.number().min(0) }).partial();
const body = z.object({ code: z.string().min(2), name: z.string().min(2), department: oid, semester: z.number().int().min(1).max(8).optional(), maxMarks: mm.optional() });
router.post('/', authorize('admin', 'dept_admin'), asyncHandler(async (req, res) => {
  const b = body.parse(req.body);
  if (req.user.role === 'dept_admin' && String(b.department) !== String(req.user.department)) throw new HttpError(403, 'You can only manage your own department');
  const s = await Subject.create(b); audit(req.user, 'subject.create', 'Subject', s._id);
  res.status(201).json({ success: true, data: s });
}));
router.patch('/:id', authorize('admin', 'dept_admin'), asyncHandler(async (req, res) => {
  const b = body.pick({ name: true, semester: true, maxMarks: true }).partial().parse(req.body);
  const s = await Subject.findById(req.params.id);
  if (!s) throw new HttpError(404, 'Subject not found');
  if (req.user.role === 'dept_admin' && String(s.department) !== String(req.user.department)) throw new HttpError(403, 'You can only manage your own department');
  if (b.maxMarks) s.maxMarks = { ...s.maxMarks.toObject(), ...b.maxMarks }; delete b.maxMarks;
  Object.assign(s, b); await s.save(); audit(req.user, 'subject.update', 'Subject', s._id);
  res.json({ success: true, data: s });
}));
module.exports = router;
