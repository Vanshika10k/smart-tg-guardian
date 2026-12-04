const router = require('express').Router();
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const { authenticate, authorize } = require('../middleware/auth');
const asyncHandler = require('../utils/asyncHandler');
const HttpError = require('../utils/HttpError');
const { oid } = require('../utils/validate');
const { ROLES } = require('../utils/roles');
const User = require('../models/User');
const audit = require('../services/audit');

router.use(authenticate);
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

router.get('/', authorize('admin', 'dept_admin'), asyncHandler(async (req, res) => {
  const f = {};
  if (req.user.role === 'dept_admin') f.department = req.user.department;
  else if (req.query.department) f.department = req.query.department;
  if (req.query.role) f.role = req.query.role;
  if (req.query.q) f.$or = [{ name: new RegExp(esc(req.query.q), 'i') }, { email: new RegExp(esc(req.query.q), 'i') }];
  const page = Math.max(+req.query.page || 1, 1), limit = Math.min(+req.query.limit || 25, 200);
  const [data, total] = await Promise.all([User.find(f).populate('department', 'name code').sort('name').skip((page - 1) * limit).limit(limit), User.countDocuments(f)]);
  res.json({ success: true, data, page, total });
}));

const createSchema = z.object({
  name: z.string().min(2), email: z.string().email(), password: z.string().min(8),
  role: z.enum(ROLES), department: oid.optional(), phone: z.string().optional(),
}).refine(v => v.role === 'admin' || v.department, { message: 'department is required for this role', path: ['department'] });

router.post('/', authorize('admin'), asyncHandler(async (req, res) => {
  const b = createSchema.parse(req.body);
  const u = await User.create({ ...b, passwordHash: await bcrypt.hash(b.password, 10) });
  audit(req.user, 'user.create', 'User', u._id, { role: u.role });
  res.status(201).json({ success: true, data: u });
}));

router.patch('/:id', authorize('admin'), asyncHandler(async (req, res) => {
  const b = z.object({ name: z.string().min(2), phone: z.string(), department: oid, role: z.enum(ROLES), active: z.boolean(), password: z.string().min(8) }).partial().parse(req.body);
  const u = await User.findById(req.params.id);
  if (!u) throw new HttpError(404, 'User not found');
  if (String(u._id) === String(req.user._id) && (b.active === false || (b.role && b.role !== u.role))) throw new HttpError(400, 'You cannot deactivate or change the role of your own account');
  const { password, ...rest } = b;
  Object.assign(u, rest);
  if (password) u.passwordHash = await bcrypt.hash(password, 10);
  await u.save();
  audit(req.user, password ? 'user.reset_password' : 'user.update', 'User', u._id, rest);
  res.json({ success: true, data: u });
}));
module.exports = router;
