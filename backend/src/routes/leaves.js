const router = require('express').Router();
const { z } = require('zod');
const { authenticate, authorize } = require('../middleware/auth');
const asyncHandler = require('../utils/asyncHandler');
const HttpError = require('../utils/HttpError');
const Leave = require('../models/LeaveApplication');
const Student = require('../models/Student');
const Class = require('../models/Class');
const audit = require('../services/audit');
const notify = require('../services/notify');

router.use(authenticate);

router.post('/', authorize('student'), asyncHandler(async (req, res) => {
  const b = z.object({ fromDate: z.coerce.date(), toDate: z.coerce.date(), reason: z.string().min(5).max(1000) })
    .refine(v => v.toDate >= v.fromDate, { message: 'toDate must be on or after fromDate', path: ['toDate'] }).parse(req.body);
  const st = await Student.findOne({ user: req.user._id });
  if (!st) throw new HttpError(404, 'Student profile not found');
  const leave = await Leave.create({ ...b, student: st._id, class: st.class });
  const cls = await Class.findById(st.class);
  if (cls?.inCharge) notify(cls.inCharge, 'New leave application', `${req.user.name} applied for leave`, '/leaves');
  res.status(201).json({ success: true, data: leave });
}));

router.get('/', authorize('student', 'class_incharge', 'admin', 'dept_admin'), asyncHandler(async (req, res) => {
  let f = {};
  if (req.user.role === 'student') f.student = (await Student.findOne({ user: req.user._id }))?._id;
  else if (req.user.role === 'class_incharge') f.class = { $in: await Class.find({ inCharge: req.user._id }).distinct('_id') };
  else if (req.user.role === 'dept_admin') f.class = { $in: await Class.find({ department: req.user.department }).distinct('_id') };
  if (req.query.status) f.status = req.query.status;
  res.json({ success: true, data: await Leave.find(f).populate({ path: 'student', populate: { path: 'user', select: 'name' } }).sort('-createdAt') });
}));

// Only the in-charge of that leave's class may decide.
router.patch('/:id/decision', authorize('class_incharge'), asyncHandler(async (req, res) => {
  const b = z.object({ status: z.enum(['approved', 'rejected']), remarks: z.string().max(500).optional() }).parse(req.body);
  const leave = await Leave.findById(req.params.id);
  if (!leave) throw new HttpError(404, 'Leave application not found');
  if (!(await Class.exists({ _id: leave.class, inCharge: req.user._id }))) throw new HttpError(403, 'You are not the in-charge of this class');
  if (leave.status !== 'pending') throw new HttpError(409, 'Already decided');
  Object.assign(leave, { ...b, decidedBy: req.user._id, decidedAt: new Date() });
  await leave.save();
  audit(req.user, `leave.${b.status}`, 'LeaveApplication', leave._id);
  const st = await Student.findById(leave.student);
  notify(st.user, `Leave ${b.status}`, b.remarks || '', '/leaves');
  res.json({ success: true, data: leave });
}));
module.exports = router;
