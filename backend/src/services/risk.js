const mongoose = require('mongoose');
const Attendance = require('../models/Attendance');
const Marks = require('../models/Marks');
const { calc } = require('./marksCalc');

// Configurable, explainable rules. Every flag carries the numbers that triggered it.
const cfg = () => ({
  attendanceMin: +process.env.RISK_ATTENDANCE_MIN || 75,
  passPercent: +process.env.RISK_PASS_PERCENT || 40,
  declineDrop: +process.env.RISK_DECLINE_DROP || 20,
  repeatedFailures: +process.env.RISK_REPEATED_FAILURES || 2,
});

async function attendanceMap(studentIds) {
  const rows = await Attendance.aggregate([
    { $match: { student: { $in: studentIds.map(id => new mongoose.Types.ObjectId(id)) } } },
    { $group: { _id: '$student', total: { $sum: 1 }, present: { $sum: { $cond: [{ $in: ['$status', ['present', 'late']] }, 1, 0] } } } },
  ]);
  const m = new Map();
  rows.forEach(r => m.set(String(r._id), +(100 * r.present / r.total).toFixed(1)));
  return m;
}

async function riskFor(studentIds) {
  const c = cfg();
  const [att, marks] = await Promise.all([attendanceMap(studentIds), Marks.find({ student: { $in: studentIds } }).populate('subject', 'name code maxMarks')]);
  const byStudent = new Map();
  marks.forEach(m => { const k = String(m.student); (byStudent.get(k) || byStudent.set(k, []).get(k)).push(m); });
  const out = new Map();
  for (const id of studentIds.map(String)) {
    const flags = [], list = byStudent.get(id) || [];
    const a = att.get(id) ?? null;
    if (a !== null && a < c.attendanceMin) flags.push({ code: 'LOW_ATTENDANCE', message: `Attendance ${a}% is below the ${c.attendanceMin}% threshold` });
    const pcts = [], failing = [];
    for (const m of list) {
      const r = calc(m, m.subject.maxMarks);
      if (r.percent == null) continue;
      pcts.push(r.percent);
      if (r.percent < c.passPercent) failing.push(`${m.subject.code} (${r.percent}%)`);
      if (m.ca1 != null && m.ca2 != null) {
        const p1 = 100 * m.ca1 / m.subject.maxMarks.ca1, p2 = 100 * m.ca2 / m.subject.maxMarks.ca2;
        if (p1 - p2 >= c.declineDrop) flags.push({ code: 'DECLINING_MARKS', message: `${m.subject.code}: CA2 (${p2.toFixed(0)}%) is ${(p1 - p2).toFixed(0)} points below CA1 (${p1.toFixed(0)}%)` });
      }
    }
    if (failing.length >= c.repeatedFailures) flags.push({ code: 'REPEATED_FAILURES', message: `Below ${c.passPercent}% in ${failing.length} subjects: ${failing.join(', ')}` });
    else if (failing.length === 1) flags.push({ code: 'FAILING_SUBJECT', message: `Below ${c.passPercent}% in ${failing[0]}` });
    out.set(id, { attendance: a, avgMarks: pcts.length ? +(pcts.reduce((x, y) => x + y, 0) / pcts.length).toFixed(1) : null, flags, atRisk: flags.length > 0 });
  }
  return out;
}
module.exports = { riskFor, attendanceMap, cfg };
