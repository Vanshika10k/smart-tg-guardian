const Marks = require('../models/Marks');
const Student = require('../models/Student');
const Subject = require('../models/Subject');
const HttpError = require('../utils/HttpError');
const { KEYS } = require('./marksCalc');

// Validates every row against Subject.maxMarks first. If any row is invalid nothing is written.
// Fields that are undefined are left alone; null clears a component.
async function applyMarks(user, classId, subjectId, records, overwrite) {
  const subject = await Subject.findById(subjectId);
  if (!subject) throw new HttpError(404, 'Subject not found');
  const ids = [...new Set(records.map(r => String(r.studentId)))];
  const valid = new Set((await Student.find({ _id: { $in: ids }, class: classId, active: true }).distinct('_id')).map(String));
  const existing = new Map((await Marks.find({ student: { $in: ids }, subject: subjectId })).map(m => [String(m.student), m]));
  const errors = [];
  records.forEach((r, i) => {
    const row = r.row || i + 1;
    if (!valid.has(String(r.studentId))) errors.push({ row, message: 'Student does not belong to this class' });
    for (const k of KEYS) {
      const v = r[k];
      if (v == null) continue;
      if (v > subject.maxMarks[k]) errors.push({ row, message: `${k} ${v} exceeds maximum ${subject.maxMarks[k]}` });
      const ex = existing.get(String(r.studentId));
      if (!overwrite && ex && ex[k] != null && ex[k] !== v) errors.push({ row, message: `${k} already has ${ex[k]}; re-upload with overwrite enabled to change it` });
    }
  });
  if (errors.length) return { saved: 0, errors };
  for (const r of records) {
    const set = { class: classId, enteredBy: user._id }, unset = {};
    for (const k of KEYS) { if (r[k] === null) unset[k] = ''; else if (r[k] !== undefined) set[k] = r[k]; }
    await Marks.findOneAndUpdate({ student: r.studentId, subject: subjectId }, { $set: set, ...(Object.keys(unset).length ? { $unset: unset } : {}) }, { upsert: true, setDefaultsOnInsert: true });
  }
  return { saved: records.length, errors: [] };
}
module.exports = { applyMarks };
