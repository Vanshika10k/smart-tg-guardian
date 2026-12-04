const router = require('express').Router();
const { z } = require('zod');
const { authenticate, authorize } = require('../middleware/auth');
const asyncHandler = require('../utils/asyncHandler');
const HttpError = require('../utils/HttpError');
const { oid } = require('../utils/validate');
const Class = require('../models/Class');
const User = require('../models/User');
const { classIdsFor } = require('../services/scope');
const audit = require('../services/audit');

router.use(authenticate);
const pop = q => q.populate('department', 'name code').populate('inCharge', 'name email').populate('academicYear', 'label');

router.get('/', asyncHandler(async (req, res) => {
  const ids = await classIdsFor(req.user);
  const f = ids === null ? {} : { _id: { $in: ids } };
  if (req.query.department && req.user.role === 'admin') f.department = req.query.department;
  res.json({ success: true, data: await pop(Class.find({ ...f, active: true }).sort('name')) });
}));

const body = z.object({ name: z.string().min(2), division: z.string().default('A'), semester: z.number().int().min(1).max(8), department: oid, academicYear: oid, inCharge: oid.optional() });

async function checkInCharge(id, department) {
  if (!id) return;
  const u = await User.findOne({ _id: id, role: 'class_incharge', active: true });
  if (!u) throw new HttpError(400, 'inCharge must be an active user with the class_incharge role');
  if (String(u.department) !== String(department)) throw new HttpError(400, 'In-charge belongs to a different department');
}

router.post('/', authorize('admin', 'dept_admin'), asyncHandler(async (req, res) => {
  const b = body.parse(req.body);
  if (req.user.role === 'dept_admin' && String(b.department) !== String(req.user.department)) throw new HttpError(403, 'You can only manage your own department');
  await checkInCharge(b.inCharge, b.department);
  const c = await Class.create(b); audit(req.user, 'class.create', 'Class', c._id);
  res.status(201).json({ success: true, data: c });
}));

router.patch('/:id', authorize('admin', 'dept_admin'), asyncHandler(async (req, res) => {
  const b = body.pick({ name: true, division: true, semester: true, inCharge: true }).partial().extend({ active: z.boolean().optional() }).parse(req.body);
  const c = await Class.findById(req.params.id);
  if (!c) throw new HttpError(404, 'Class not found');
  if (req.user.role === 'dept_admin' && String(c.department) !== String(req.user.department)) throw new HttpError(403, 'You can only manage your own department');
  await checkInCharge(b.inCharge, c.department);
  Object.assign(c, b); await c.save(); audit(req.user, 'class.update', 'Class', c._id, b);
  res.json({ success: true, data: c });
}));
module.exports = router;
