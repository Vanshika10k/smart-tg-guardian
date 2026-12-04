const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const { z } = require('zod');
const User = require('../models/User');
const HttpError = require('../utils/HttpError');
const asyncHandler = require('../utils/asyncHandler');
const { authenticate } = require('../middleware/auth');
const { ROLES } = require('../utils/roles');

const limiter = rateLimit({ windowMs: 15 * 60 * 1000, max: +process.env.AUTH_RATE_LIMIT || 30, standardHeaders: true, legacyHeaders: false });
const loginSchema = z.object({ email: z.string().email(), password: z.string().min(1), role: z.enum(ROLES).optional() });

router.post('/login', limiter, asyncHandler(async (req, res) => {
  const { email, password, role } = loginSchema.parse(req.body);
  const user = await User.findOne({ email }).select('+passwordHash');
  const ok = user && user.active && await bcrypt.compare(password, user.passwordHash);
  // `role` is only the role picker on the login form: it must match the stored role, it never grants one.
  if (!ok || (role && role !== user.role)) throw new HttpError(401, 'Invalid email, password or role');
  const token = jwt.sign({ sub: user.id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '8h' });
  res.json({ success: true, token, user: { id: user.id, name: user.name, email: user.email, role: user.role, department: user.department } });
}));

router.post('/change-password', authenticate, asyncHandler(async (req, res) => {
  const b = z.object({ currentPassword: z.string().min(1), newPassword: z.string().min(8) }).parse(req.body);
  const u = await User.findById(req.user._id).select('+passwordHash');
  if (!(await bcrypt.compare(b.currentPassword, u.passwordHash))) throw new HttpError(400, 'Current password is incorrect');
  u.passwordHash = await bcrypt.hash(b.newPassword, 10); await u.save();
  res.json({ success: true });
}));

router.get('/me', authenticate, (req, res) => res.json({ success: true, user: req.user }));
module.exports = router;
