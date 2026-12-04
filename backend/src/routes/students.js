const router = require('express').Router();
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const { authenticate, authorize } = require('../middleware/auth');
const asyncHandler = require('../utils/asyncHandler');
const HttpError = require('../utils/HttpError');
const { oid } = require('../utils/validate');
const Student = require('../models/Student');
const User = require('../models/User');
const Class = require('../models/Class');
const { studentFilter, canAccessStudent } = require('../services/scope');
const { riskFor } = require('../services/risk');
const audit = require('../services/audit');
const notify = require('../services/notify');

router.use(authenticate);
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const STAFF = ['admin', 'dept_admin', 'class_incharge', 'tg', 'subject_teacher'];

router.get('/', authorize(...STAFF), asyncHandler(async (req, res) => {
  const page = Math.max(+req.query.page || 1, 1), limit = Math.min(+req.query.limit || 20, 200);
  const filter = { ...(await studentFilter(req.user)), active: true };
  if (req.query.classId) filter.class = req.query.classId;
  if (req.query.q) {
    const ids = await User.find({ role: 'student', name: new RegExp(esc(req.query.q), 'i') }).distinct('_id');
    filter.$or = [{ usn: new RegExp(esc(req.query.q), 'i') }, { user: { $in: ids } }];
  }
  const sort = ['usn', '-usn'].includes(req.query.sort) ? req.query.sort : 'usn';
  const [rows, total] = await Promise.all([
    Student.find(filter).populate('user', 'name email').populate('class', 'name division').populate('tg', 'name').sort(sort).skip((page - 1) * limit).limit(limit),
    Student.countDocuments(filter),
  ]);
  let data = rows.map(r => r.toObject());
  if (req.query.risk === '1') { const risk = await riskFor(rows.map(r => r.id)); data = data.map(d => ({ ...d, risk: risk.get(String(d._id)) })); }
  res.json({ success: true, data, page, total });
}));

router.get('/me', authorize('student'), asyncHandler(async (req, res) => {
  const s = await Student.findOne({ user: req.user._id }).populate('user', 'name email phone').populate('department', 'name code')
    .populate({ path: 'class', populate: [{ path: 'inCharge', select: 'name email phone' }, { path: 'academicYear', select: 'label' }] }).populate('tg', 'name email phone');
  if (!s) throw new HttpError(404, 'Student profile not found');
  res.json({ success: true, data: s });
}));

router.post('/', authorize('admin', 'dept_admin'), asyncHandler(async (req, res) => {
  const b = z.object({ name: z.string().min(2), email: z.string().email(), usn: z.string().min(3), password: z.string().min(8).optional(), classId: oid, tgId: oid.optional(), contactNo: z.string().optional() }).parse(req.body);
  const cls = await Class.findById(b.classId);
  if (!cls) throw new HttpError(400, 'Class not found');
  if (req.user.role === 'dept_admin' && String(cls.department) !== String(req.user.department)) throw new HttpError(403, 'You can only manage your own department');
  if (b.tgId && !(await User.exists({ _id: b.tgId, role: 'tg', active: true, department: cls.department }))) throw new HttpError(400, 'TG must be an active teacher guardian of the same department');
  const password = b.password || b.usn.toUpperCase();
  const user = await User.create({ name: b.name, email: b.email, role: 'student', department: cls.department, phone: b.contactNo, passwordHash: await bcrypt.hash(password, 10) });
  try {
    const s = await Student.create({ user: user._id, usn: b.usn, department: cls.department, class: cls._id, academicYear: cls.academicYear, tg: b.tgId, contactNo: b.contactNo });
    audit(req.user, 'student.create', 'Student', s._id);
    res.status(201).json({ success: true, data: s, initialPassword: b.password ? undefined : 'USN (uppercase)' });
  } catch (e) { await user.deleteOne(); throw e; }
}));

router.patch('/:id', authorize('admin', 'dept_admin'), asyncHandler(async (req, res) => {
  const b = z.object({ classId: oid, tgId: oid.nullable(), contactNo: z.string(), active: z.boolean() }).partial().parse(req.body);
  const s = await Student.findOne({ _id: req.params.id, ...(await studentFilter(req.user)) });
  if (!s) throw new HttpError(404, 'Student not found');
  if (b.classId) {
    const c = await Class.findById(b.classId);
    if (!c || String(c.department) !== String(s.department)) throw new HttpError(400, 'Class must exist in the student\'s department');
    s.class = c._id; s.academicYear = c.academicYear;
  }
  if (b.tgId !== undefined) {
    if (b.tgId && !(await User.exists({ _id: b.tgId, role: 'tg', active: true, department: s.department }))) throw new HttpError(400, 'TG must be an active teacher guardian of the same department');
    s.tg = b.tgId; if (b.tgId) notify(b.tgId, 'New mentee assigned', 'A student was assigned to you', '/students');
  }
  if (b.contactNo !== undefined) s.contactNo = b.contactNo;
  if (b.active !== undefined) { s.active = b.active; await User.findByIdAndUpdate(s.user, { active: b.active }); }
  await s.save(); audit(req.user, 'student.update', 'Student', s._id, b);
  res.json({ success: true, data: s });
}));

router.get('/:id', asyncHandler(async (req, res) => {
  if (!(await canAccessStudent(req.user, req.params.id))) throw new HttpError(403, 'You cannot access this student');
  const s = await Student.findById(req.params.id).populate('user', 'name email phone').populate('department', 'name code')
    .populate({ path: 'class', populate: { path: 'inCharge', select: 'name email' } }).populate('tg', 'name email phone');
  const risk = (await riskFor([s.id])).get(s.id);
  res.json({ success: true, data: { ...s.toObject(), risk } });
}));
module.exports = router;
