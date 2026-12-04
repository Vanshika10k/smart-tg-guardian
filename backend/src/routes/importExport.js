const router = require('express').Router();
const multer = require('multer');
const ExcelJS = require('exceljs');
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const { authenticate, authorize } = require('../middleware/auth');
const asyncHandler = require('../utils/asyncHandler');
const HttpError = require('../utils/HttpError');
const { oid } = require('../utils/validate');
const User = require('../models/User'), Student = require('../models/Student'), Class = require('../models/Class');
const { teaches, studentFilter } = require('../services/scope');
const { applyAttendance } = require('../services/attendanceService');
const { applyMarks } = require('../services/marksService');
const { sendReport } = require('../services/reportOutput');
const audit = require('../services/audit');

router.use(authenticate);
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_r, f, cb) => (/\.xlsx$/i.test(f.originalname) ? cb(null, true) : cb(new HttpError(400, 'Only .xlsx files are accepted'))) });

const norm = s => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const cell = v => { if (v == null) return ''; if (typeof v === 'object') return String(v.text ?? v.result ?? (v.richText ? v.richText.map(t => t.text).join('') : '') ?? '').trim(); return String(v).trim(); };

async function parse(buffer, aliases, required) {
  const wb = new ExcelJS.Workbook();
  try { await wb.xlsx.load(buffer); } catch { throw new HttpError(400, 'File is not a valid .xlsx workbook'); }
  const ws = wb.worksheets[0];
  if (!ws) throw new HttpError(400, 'Workbook has no sheets');
  const idx = {};
  ws.getRow(1).eachCell((c, n) => { const h = norm(cell(c.value)); for (const [key, names] of Object.entries(aliases)) if (names.includes(h)) idx[key] = n; });
  const missing = required.filter(k => !idx[k]);
  if (missing.length) throw new HttpError(400, `Missing required column(s): ${missing.map(m => aliases[m][0]).join(', ')}`);
  const rows = [];
  ws.eachRow((r, n) => { if (n === 1) return; const o = { row: n }; let any = false; for (const k in idx) { o[k] = cell(r.getCell(idx[k]).value); if (o[k]) any = true; } if (any) rows.push(o); });
  if (!rows.length) throw new HttpError(400, 'No data rows found');
  if (rows.length > 2000) throw new HttpError(400, 'Too many rows (max 2000)');
  return rows;
}

const TEMPLATES = {
  students: { cols: ['Sr. No.', 'USN Number', 'Name of Students', 'Email Id', 'Contact No.', 'Name of TG (Contact No.)'], sample: [1, '1SB26CS999', 'Sample Student', 'sample.student@example.edu', '9000000000', 'TG Name (9000000001)'] },
  attendance: { cols: ['USN', 'Status (P/A/L)'], sample: ['1SB26CS001', 'P'] },
  marks: { cols: ['USN', 'CA1', 'CA2', 'TA', 'End Semester'], sample: ['1SB26CS001', 15, 16, 8, ''] },
};
router.get('/template/:type', authorize('admin', 'dept_admin', 'subject_teacher'), asyncHandler(async (req, res) => {
  const t = TEMPLATES[req.params.type];
  if (!t) throw new HttpError(404, 'Unknown template');
  const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet('Template');
  ws.addRow(t.cols).font = { bold: true }; ws.addRow(t.sample); ws.columns.forEach(c => (c.width = 24));
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${req.params.type}-template.xlsx"`);
  await wb.xlsx.write(res); res.end();
}));

// ---- Student bulk import (admin / dept admin) ----
router.post('/students', authorize('admin', 'dept_admin'), upload.single('file'), asyncHandler(async (req, res) => {
  if (!req.file) throw new HttpError(400, 'Upload a .xlsx file in the "file" field');
  const { classId } = z.object({ classId: oid }).parse(req.body);
  const cls = await Class.findById(classId);
  if (!cls) throw new HttpError(400, 'Class not found');
  if (req.user.role === 'dept_admin' && String(cls.department) !== String(req.user.department)) throw new HttpError(403, 'You can only import into your own department');
  const rows = await parse(req.file.buffer, { usn: ['usn', 'usnnumber'], name: ['nameofstudents', 'name', 'studentname'], email: ['emailid', 'email'], contact: ['contactno', 'phone'], tg: ['nameoftgcontactno', 'nameoftg', 'tg'] }, ['usn', 'name', 'email']);
  const tgs = await User.find({ role: 'tg', active: true, department: cls.department });
  const seenU = new Set(), seenE = new Set(), errors = [], warnings = [];
  let created = 0;
  for (const r of rows) {
    const usn = r.usn.toUpperCase(), email = r.email.toLowerCase();
    if (!r.name || r.name.length < 2) { errors.push({ row: r.row, message: 'Name is missing' }); continue; }
    if (!z.string().email().safeParse(email).success) { errors.push({ row: r.row, message: `Invalid email "${r.email}"` }); continue; }
    if (usn.length < 3) { errors.push({ row: r.row, message: 'Invalid USN' }); continue; }
    if (seenU.has(usn) || seenE.has(email)) { errors.push({ row: r.row, message: `Duplicate USN/email inside the file (${usn})` }); continue; }
    seenU.add(usn); seenE.add(email);
    if (await Student.exists({ usn }) || await User.exists({ email })) { errors.push({ row: r.row, message: `Already exists: ${usn} / ${email} (not overwritten)` }); continue; }
    let tg;
    if (r.tg) { const nm = norm(r.tg.split('(')[0]); tg = tgs.find(t => norm(t.name) === nm); if (!tg) warnings.push({ row: r.row, message: `TG "${r.tg.split('(')[0].trim()}" not found in this department; student created without a TG` }); }
    const user = await User.create({ name: r.name, email, role: 'student', department: cls.department, phone: r.contact, passwordHash: await bcrypt.hash(usn, 10) });
    try { await Student.create({ user: user._id, usn, department: cls.department, class: cls._id, academicYear: cls.academicYear, tg: tg?._id, contactNo: r.contact }); created++; }
    catch (e) { await user.deleteOne(); errors.push({ row: r.row, message: e.message }); }
  }
  audit(req.user, 'import.students', 'Class', cls._id, { created, errors: errors.length });
  res.json({ success: true, summary: { totalRows: rows.length, created, skipped: errors.length, warnings: warnings.length, note: 'New students get their USN (uppercase) as the initial password.' }, errors, warnings });
}));

// ---- Attendance import (assigned teacher) ----
router.post('/attendance', authorize('subject_teacher'), upload.single('file'), asyncHandler(async (req, res) => {
  if (!req.file) throw new HttpError(400, 'Upload a .xlsx file in the "file" field');
  const b = z.object({ classId: oid, subjectId: oid, date: z.coerce.date(), session: z.coerce.number().int().min(1).default(1) }).parse(req.body);
  if (!(await teaches(req.user, b.subjectId, b.classId))) throw new HttpError(403, 'You are not assigned to this subject and class');
  const rows = await parse(req.file.buffer, { usn: ['usn', 'usnnumber'], status: ['statuspal', 'status', 'attendance'] }, ['usn', 'status']);
  const studs = await Student.find({ class: b.classId, active: true });
  const byUsn = new Map(studs.map(s => [s.usn, s]));
  const map = { p: 'present', present: 'present', a: 'absent', absent: 'absent', l: 'late', late: 'late' };
  const errors = [], seen = new Set(), records = [];
  for (const r of rows) {
    const usn = r.usn.toUpperCase(), s = byUsn.get(usn), st = map[r.status.toLowerCase()];
    if (!s) errors.push({ row: r.row, message: `USN ${usn} is not in this class` });
    else if (!st) errors.push({ row: r.row, message: `Invalid status "${r.status}" (use P, A or L)` });
    else if (seen.has(usn)) errors.push({ row: r.row, message: `Duplicate USN ${usn} in file` });
    else { seen.add(usn); records.push({ studentId: s.id, status: st }); }
  }
  const result = records.length ? await applyAttendance(req.user, b, records) : { created: 0, edited: 0, unchanged: 0 };
  audit(req.user, 'import.attendance', 'Class', b.classId, { ...result, errors: errors.length });
  res.json({ success: true, summary: { totalRows: rows.length, ...result, skipped: errors.length }, errors });
}));

// ---- Marks import (assigned teacher) ----
router.post('/marks', authorize('subject_teacher'), upload.single('file'), asyncHandler(async (req, res) => {
  if (!req.file) throw new HttpError(400, 'Upload a .xlsx file in the "file" field');
  const b = z.object({ classId: oid, subjectId: oid, overwrite: z.enum(['true', 'false']).default('false') }).parse(req.body);
  if (!(await teaches(req.user, b.subjectId, b.classId))) throw new HttpError(403, 'You are not assigned to this subject and class');
  const rows = await parse(req.file.buffer, { usn: ['usn', 'usnnumber'], ca1: ['ca1'], ca2: ['ca2'], ta: ['ta'], endSem: ['endsemester', 'endsem', 'ese'] }, ['usn']);
  const studs = await Student.find({ class: b.classId, active: true }); const byUsn = new Map(studs.map(s => [s.usn, s]));
  const errors = [], seen = new Set(), records = [];
  for (const r of rows) {
    const usn = r.usn.toUpperCase(), s = byUsn.get(usn);
    if (!s) { errors.push({ row: r.row, message: `USN ${usn} is not in this class` }); continue; }
    if (seen.has(usn)) { errors.push({ row: r.row, message: `Duplicate USN ${usn} in file` }); continue; }
    const rec = { row: r.row, studentId: s.id }; let bad = false;
    for (const k of ['ca1', 'ca2', 'ta', 'endSem']) { if (r[k] === undefined || r[k] === '') continue; const n = Number(r[k]); if (!Number.isFinite(n) || n < 0) { errors.push({ row: r.row, message: `${k} "${r[k]}" is not a valid number` }); bad = true; } else rec[k] = n; }
    if (!bad) { seen.add(usn); records.push(rec); }
  }
  const result = await applyMarks(req.user, b.classId, b.subjectId, records, b.overwrite === 'true');
  const all = [...errors, ...result.errors];
  // All-or-nothing for valid-looking rows is handled in applyMarks; rows rejected earlier are reported but valid rows are saved only when there are no range/conflict errors.
  audit(req.user, 'import.marks', 'Class', b.classId, { saved: result.saved, errors: all.length });
  res.status(all.length && !result.saved ? 400 : 200).json({ success: !!result.saved || !all.length, summary: { totalRows: rows.length, saved: result.saved, skipped: all.length }, errors: all });
}));

// ---- Export students (scoped) ----
router.get('/export/students', authorize('admin', 'dept_admin', 'class_incharge', 'tg', 'subject_teacher'), asyncHandler(async (req, res) => {
  const f = { ...(await studentFilter(req.user)), active: true }; if (req.query.classId) f.class = req.query.classId;
  const rows = await Student.find(f).populate('user', 'name email').populate('class', 'name division').populate('tg', 'name').sort('usn');
  await sendReport(res, ['xlsx', 'pdf', 'json'].includes(req.query.format) ? req.query.format : 'xlsx', 'Students',
    [{ header: 'USN', key: 'usn' }, { header: 'Name', key: 'name', width: 26 }, { header: 'Email', key: 'email', width: 30 }, { header: 'Class', key: 'class' }, { header: 'Contact', key: 'contact' }, { header: 'TG', key: 'tg', width: 22 }],
    rows.map(s => ({ usn: s.usn, name: s.user.name, email: s.user.email, class: `${s.class.name} ${s.class.division}`, contact: s.contactNo, tg: s.tg?.name })));
}));
module.exports = router;
