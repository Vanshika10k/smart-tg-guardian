const router = require('express').Router();
const { z } = require('zod');
const { authenticate, authorize } = require('../middleware/auth');
const asyncHandler = require('../utils/asyncHandler');
const HttpError = require('../utils/HttpError');
const { oid } = require('../utils/validate');
const Announcement = require('../models/Announcement');
const Class = require('../models/Class');
const { announcementFilter, teaches } = require('../services/scope');
const audit = require('../services/audit');

router.use(authenticate);
router.get('/', asyncHandler(async (req, res) => {
  const f = await announcementFilter(req.user);
  const data = await Announcement.find(f).populate('author', 'name role').populate('class', 'name').populate('subject', 'code').sort('-createdAt').limit(+req.query.limit || 50);
  res.json({ success: true, data });
}));

router.post('/', authorize('admin', 'dept_admin', 'class_incharge', 'subject_teacher'), asyncHandler(async (req, res) => {
  const b = z.object({ title: z.string().min(3).max(150), body: z.string().min(3).max(3000), scope: z.enum(['institution', 'department', 'class', 'subject']), departmentId: oid.optional(), classId: oid.optional(), subjectId: oid.optional() }).parse(req.body);
  const doc = { title: b.title, body: b.body, scope: b.scope, author: req.user._id };
  const role = req.user.role;
  if (b.scope === 'institution') { if (role !== 'admin') throw new HttpError(403, 'Only the admin can post institution-wide'); }
  else if (b.scope === 'department') {
    if (!['admin', 'dept_admin'].includes(role)) throw new HttpError(403, 'Not allowed to post department announcements');
    doc.department = role === 'admin' ? b.departmentId : req.user.department;
    if (!doc.department) throw new HttpError(400, 'departmentId is required');
  } else {
    if (!b.classId) throw new HttpError(400, 'classId is required');
    const c = await Class.findById(b.classId);
    if (!c) throw new HttpError(400, 'Class not found');
    doc.class = c._id; doc.department = c.department;
    if (b.scope === 'class') {
      const ok = role === 'admin' || (role === 'dept_admin' && String(c.department) === String(req.user.department)) || (role === 'class_incharge' && String(c.inCharge) === String(req.user._id));
      if (!ok) throw new HttpError(403, 'You cannot post to this class');
    } else {
      if (role !== 'subject_teacher' || !b.subjectId || !(await teaches(req.user, b.subjectId, b.classId))) throw new HttpError(403, 'You can only post for your assigned subject and class');
      doc.subject = b.subjectId;
    }
  }
  const a = await Announcement.create(doc); audit(req.user, 'announcement.create', 'Announcement', a._id);
  res.status(201).json({ success: true, data: a });
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const a = await Announcement.findById(req.params.id);
  if (!a) throw new HttpError(404, 'Not found');
  if (req.user.role !== 'admin' && String(a.author) !== String(req.user._id)) throw new HttpError(403, 'You can only delete your own announcements');
  await a.deleteOne(); res.json({ success: true });
}));
module.exports = router;
