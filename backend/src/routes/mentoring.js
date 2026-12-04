const router = require('express').Router();
const { z } = require('zod');
const { authenticate, authorize } = require('../middleware/auth');
const asyncHandler = require('../utils/asyncHandler');
const HttpError = require('../utils/HttpError');
const { oid } = require('../utils/validate');
const MentoringSession = require('../models/MentoringSession');
const Student = require('../models/Student');
const { studentFilter } = require('../services/scope');
const notify = require('../services/notify');
const audit = require('../services/audit');

router.use(authenticate);
const pop = q => q.populate({ path: 'student', select: 'usn user', populate: { path: 'user', select: 'name' } }).populate('tg', 'name');

router.get('/', asyncHandler(async (req, res) => {
  const allowed = await Student.find(await studentFilter(req.user)).distinct('_id');
  const f = { student: { $in: allowed } };
  if (req.query.studentId) f.student = allowed.some(i => String(i) === req.query.studentId) ? req.query.studentId : { $in: [] };
  if (req.query.status) f.status = req.query.status;
  if (req.query.upcoming === '1') { f.status = 'scheduled'; f.scheduledAt = { $gte: new Date() }; }
  const rows = await pop(MentoringSession.find(f).sort(req.query.upcoming === '1' ? 'scheduledAt' : '-scheduledAt').limit(200));
  // Students see agenda/remarks but not the TG's private concerns notes.
  res.json({ success: true, data: req.user.role === 'student' ? rows.map(r => { const o = r.toObject(); delete o.concerns; return o; }) : rows });
}));

router.post('/', authorize('tg'), asyncHandler(async (req, res) => {
  const b = z.object({ studentId: oid, scheduledAt: z.coerce.date(), agenda: z.string().max(2000).optional() }).parse(req.body);
  const st = await Student.findOne({ _id: b.studentId, tg: req.user._id, active: true });
  if (!st) throw new HttpError(403, 'This student is not assigned to you');
  const s = await MentoringSession.create({ student: st._id, tg: req.user._id, scheduledAt: b.scheduledAt, agenda: b.agenda });
  notify(st.user, 'Mentoring meeting scheduled', `${req.user.name} scheduled a meeting on ${b.scheduledAt.toDateString()}`, '/mentoring');
  audit(req.user, 'mentoring.schedule', 'MentoringSession', s._id);
  res.status(201).json({ success: true, data: s });
}));

router.patch('/:id', authorize('tg'), asyncHandler(async (req, res) => {
  const b = z.object({
    scheduledAt: z.coerce.date(), agenda: z.string().max(2000), remarks: z.string().max(4000), concerns: z.string().max(4000),
    status: z.enum(['scheduled', 'completed', 'cancelled']),
    followUps: z.array(z.object({ action: z.string().min(1), due: z.coerce.date().optional(), done: z.boolean().optional() })),
  }).partial().parse(req.body);
  const s = await MentoringSession.findOne({ _id: req.params.id, tg: req.user._id });
  if (!s) throw new HttpError(404, 'Session not found');
  Object.assign(s, b); await s.save();
  res.json({ success: true, data: s });
}));
module.exports = router;
