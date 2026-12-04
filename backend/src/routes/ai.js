const router = require('express').Router();
const { z } = require('zod');
const { authenticate, authorize } = require('../middleware/auth');
const asyncHandler = require('../utils/asyncHandler');
const HttpError = require('../utils/HttpError');
const { oid } = require('../utils/validate');
const Student = require('../models/Student'), Marks = require('../models/Marks'), Class = require('../models/Class'), Mentoring = require('../models/MentoringSession');
const { canAccessStudent, bulkClassAccess, studentFilter } = require('../services/scope');
const { riskFor } = require('../services/risk');
const { calc } = require('../services/marksCalc');

router.use(authenticate);

const SYSTEM = 'You are an academic mentoring assistant for a college. Use ONLY the JSON data provided; never invent marks, attendance or events. ' +
  'Do not give medical or psychological diagnoses. Write concise, practical, plain-language output. If data is missing, say so.';

async function callModel(task, data) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': process.env.AI_API_KEY, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: process.env.AI_MODEL || 'claude-sonnet-4-6', max_tokens: 900, system: SYSTEM, messages: [{ role: 'user', content: `${task}\n\nDATA:\n${JSON.stringify(data, null, 1)}` }] }),
  });
  if (!res.ok) throw new HttpError(502, `AI provider error (${res.status})`);
  const j = await res.json();
  return j.content.filter(c => c.type === 'text').map(c => c.text).join('\n');
}

async function studentData(id) {
  const [s, marks, risk, sessions] = await Promise.all([Student.findById(id).populate('user', 'name'), Marks.find({ student: id }).populate('subject', 'code name maxMarks'), riskFor([id]), Mentoring.find({ student: id, status: 'completed' }).sort('-scheduledAt').limit(3)]);
  const r = risk.get(id);
  return { student: { usn: s.usn, name: s.user.name }, attendancePercent: r.attendance, averageMarksPercent: r.avgMarks,
    marks: marks.map(m => ({ subject: m.subject.code, ca1: m.ca1, ca2: m.ca2, ta: m.ta, endSem: m.endSem, ...calc(m, m.subject.maxMarks) })), riskIndicators: r.flags,
    recentMentoring: sessions.map(x => ({ date: x.scheduledAt, remarks: x.remarks })) };
}

const TASKS = {
  summary: 'Summarise this student\'s academic marks and trends in 5-7 sentences.',
  risk: 'Explain, in plain language, why this student was flagged, referring only to the riskIndicators and numbers given. Do not speculate about personal causes.',
  agenda: 'Prepare a structured agenda (4-6 bullet points) for a teacher-guardian mentoring meeting with this student, plus 3 suggested follow-up actions.',
  improvement: 'Give 5 practical, specific academic improvement suggestions based on the data.',
};
const ROLES = { summary: ['tg', 'class_incharge', 'dept_admin', 'admin', 'student'], risk: ['tg', 'class_incharge', 'dept_admin', 'admin'], agenda: ['tg'], improvement: ['tg', 'class_incharge', 'dept_admin', 'admin', 'student'] };

router.get('/status', (_req, res) => res.json({ success: true, configured: !!process.env.AI_API_KEY }));

function requireKey() {
  if (!process.env.AI_API_KEY) throw Object.assign(new HttpError(503, 'AI features are not configured. Set AI_API_KEY in backend/.env to enable them.'), { configured: false });
}
const wrap = (basedOn, text) => ({ success: true, aiGenerated: true, disclaimer: 'AI-generated suggestion based on the records shown. It is not a verified academic record.', basedOn, text });

router.post('/student/:kind', asyncHandler(async (req, res) => {
  const kind = req.params.kind;
  if (!TASKS[kind]) throw new HttpError(404, 'Unknown AI task');
  if (!ROLES[kind].includes(req.user.role)) throw new HttpError(403, 'You do not have access to this AI feature');
  const { studentId } = z.object({ studentId: oid.optional() }).parse(req.body);
  let id = studentId;
  if (req.user.role === 'student') id = (await Student.findOne({ user: req.user._id }))?.id;
  if (!id) throw new HttpError(400, 'studentId is required');
  if (!(await canAccessStudent(req.user, id))) throw new HttpError(403, 'You cannot access this student');
  requireKey();
  const data = await studentData(id);
  res.json(wrap(data, await callModel(TASKS[kind], data)));
}));

router.post('/class-report', authorize('class_incharge', 'dept_admin', 'admin'), asyncHandler(async (req, res) => {
  const { classId } = z.object({ classId: oid }).parse(req.body);
  if (!(await bulkClassAccess(req.user, classId))) throw new HttpError(403, 'You cannot access this class');
  requireKey();
  const studs = await Student.find({ class: classId, active: true }); const risk = await riskFor(studs.map(s => s.id));
  const v = [...risk.values()]; const avg = k => { const a = v.map(r => r[k]).filter(x => x != null); return a.length ? +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(1) : null; };
  const data = { strength: studs.length, averageAttendance: avg('attendance'), averageMarks: avg('avgMarks'), atRiskCount: v.filter(r => r.atRisk).length, commonFlags: v.flatMap(r => r.flags.map(f => f.code)).reduce((m, c) => ((m[c] = (m[c] || 0) + 1), m), {}) };
  res.json(wrap(data, await callModel('Write a short readable class performance report (about 150 words) for the class in-charge.', data)));
}));

router.post('/department-insights', authorize('dept_admin', 'admin'), asyncHandler(async (req, res) => {
  requireKey();
  const classes = await Class.find(req.user.role === 'admin' ? {} : { department: req.user.department });
  const rows = [];
  for (const c of classes) { const ids = (await Student.find({ class: c._id, active: true }).distinct('_id')).map(String); const risk = [...(await riskFor(ids)).values()]; const a = k => { const x = risk.map(r => r[k]).filter(n => n != null); return x.length ? +(x.reduce((p, n) => p + n, 0) / x.length).toFixed(1) : null; }; rows.push({ class: `${c.name} ${c.division}`, students: ids.length, attendance: a('attendance'), marks: a('avgMarks'), atRisk: risk.filter(r => r.atRisk).length }); }
  res.json(wrap(rows, await callModel('Summarise department-level trends, point out the classes needing attention, and suggest 3 actions.', rows)));
}));
module.exports = router;
