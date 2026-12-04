const router = require('express').Router();
const { z } = require('zod');
const { authenticate, authorize } = require('../middleware/auth');
const asyncHandler = require('../utils/asyncHandler');
const HttpError = require('../utils/HttpError');
const Department = require('../models/Department');
const AcademicYear = require('../models/AcademicYear');
const audit = require('../services/audit');

router.use(authenticate);
router.get('/', asyncHandler(async (req, res) => {
  const f = req.user.role === 'admin' ? {} : { _id: req.user.department };
  res.json({ success: true, data: await Department.find(f).sort('name') });
}));
router.post('/', authorize('admin'), asyncHandler(async (req, res) => {
  const b = z.object({ name: z.string().min(2), code: z.string().min(2).max(8) }).parse(req.body);
  const d = await Department.create(b); audit(req.user, 'department.create', 'Department', d._id);
  res.status(201).json({ success: true, data: d });
}));
router.patch('/:id', authorize('admin'), asyncHandler(async (req, res) => {
  const b = z.object({ name: z.string().min(2), active: z.boolean() }).partial().parse(req.body);
  const d = await Department.findByIdAndUpdate(req.params.id, b, { new: true });
  if (!d) throw new HttpError(404, 'Department not found');
  audit(req.user, 'department.update', 'Department', d._id, b); res.json({ success: true, data: d });
}));

// Academic years (mounted at /api/departments/academic-years for simplicity)
router.get('/academic-years/all', asyncHandler(async (_req, res) => res.json({ success: true, data: await AcademicYear.find().sort('-label') })));
router.post('/academic-years', authorize('admin'), asyncHandler(async (req, res) => {
  const b = z.object({ label: z.string().regex(/^\d{4}-\d{2}$/, 'Use format 2026-27'), current: z.boolean().optional() }).parse(req.body);
  if (b.current) await AcademicYear.updateMany({}, { current: false });
  res.status(201).json({ success: true, data: await AcademicYear.create(b) });
}));
module.exports = router;
