const Attendance = require('../models/Attendance');
const Student = require('../models/Student');
const HttpError = require('../utils/HttpError');

// Shared by the API and Excel import. Existing records are only changed when status differs, and the old value is kept in history.
async function applyAttendance(user, { classId, subjectId, date, session }, records) {
  const ids = [...new Set(records.map(r => String(r.studentId)))];
  const valid = await Student.countDocuments({ _id: { $in: ids }, class: classId, active: true });
  if (valid !== ids.length) throw new HttpError(400, 'Some students do not belong to this class');
  let created = 0, edited = 0, unchanged = 0;
  for (const r of records) {
    const key = { student: r.studentId, subject: subjectId, date, session };
    const ex = await Attendance.findOne(key);
    if (!ex) { await Attendance.create({ ...key, class: classId, status: r.status, markedBy: user._id }); created++; }
    else if (ex.status !== r.status) {
      ex.history.push({ status: ex.status, by: ex.markedBy, at: ex.updatedAt });
      ex.status = r.status; ex.markedBy = user._id; await ex.save(); edited++;
    } else unchanged++;
  }
  return { created, edited, unchanged };
}
module.exports = { applyAttendance };
