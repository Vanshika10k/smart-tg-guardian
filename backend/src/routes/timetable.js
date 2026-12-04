const router = require('express').Router();
const { z } = require('zod');
const { authenticate, authorize } = require('../middleware/auth');
const asyncHandler = require('../utils/asyncHandler');
const HttpError = require('../utils/HttpError');
const { oid } = require('../utils/validate');
const Timetable = require('../models/Timetable');
const Class = require('../models/Class');
const Student = require('../models/Student');
const { canAccessClass, classIdsFor } = require('../services/scope');

router.use(authenticate);
router.get('/', asyncHandler(async (req, res) => {
  let classId = req.query.classId;
  if (!classId) { const ids = await classIdsFor(req.user); classId = ids && ids[0]; }
  if (!classId) return res.json({ success: true, data: [] });
  if (!(await canAccessClass(req.user, classId))) throw new HttpError(403, 'You cannot access this class');
  res.json({ success: true, classId, data: await Timetable.find({ class: classId }).populate('subject', 'code name').populate('teacher', 'name').sort('day startTime') });
}));

async function canManage(user, classId) {
  const c = await Class.findById(classId);
  if (!c) throw new HttpError(400, 'Class not found');
  const ok = user.role === 'admin' || (user.role === 'dept_admin' && String(c.department) === String(user.department)) || (user.role === 'class_incharge' && String(c.inCharge) === String(user._id));
  if (!ok) throw new HttpError(403, 'You cannot manage this timetable');
}
router.post('/', authorize('admin', 'dept_admin', 'class_incharge'), asyncHandler(async (req, res) => {
  const b = z.object({ class: oid, day: z.number().int().min(1).max(6), startTime: z.string().regex(/^\d{2}:\d{2}$/), endTime: z.string().regex(/^\d{2}:\d{2}$/), subject: oid, teacher: oid.optional(), room: z.string().optional() })
    .refine(v => v.endTime > v.startTime, { message: 'endTime must be after startTime', path: ['endTime'] }).parse(req.body);
  await canManage(req.user, b.class);
  res.status(201).json({ success: true, data: await Timetable.create(b) });
}));
router.delete('/:id', authorize('admin', 'dept_admin', 'class_incharge'), asyncHandler(async (req, res) => {
  const t = await Timetable.findById(req.params.id);
  if (!t) throw new HttpError(404, 'Not found');
  await canManage(req.user, t.class); await t.deleteOne(); res.json({ success: true });
}));
module.exports = router;
