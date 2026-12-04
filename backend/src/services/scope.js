const Class = require('../models/Class');
const TeacherAssignment = require('../models/TeacherAssignment');
const Student = require('../models/Student');

async function classIdsFor(user) {
  switch (user.role) {
    case 'admin': return null;
    case 'dept_admin': return Class.find({ department: user.department }).distinct('_id');
    case 'class_incharge': return Class.find({ inCharge: user._id }).distinct('_id');
    case 'subject_teacher': return TeacherAssignment.find({ teacher: user._id }).distinct('class');
    case 'tg': return Student.find({ tg: user._id }).distinct('class');
    case 'student': return Student.find({ user: user._id }).distinct('class');
    default: return [];
  }
}

async function studentFilter(user) {
  if (user.role === 'admin') return {};
  if (user.role === 'dept_admin') return { department: user.department };
  if (user.role === 'tg') return { tg: user._id };
  if (user.role === 'student') return { user: user._id };
  return { class: { $in: await classIdsFor(user) } };
}

async function canAccessStudent(user, studentId) {
  return !!(await Student.exists({ _id: studentId, ...(await studentFilter(user)) }));
}
async function canAccessClass(user, classId) {
  const ids = await classIdsFor(user);
  return ids === null || ids.some(i => String(i) === String(classId));
}
async function teaches(user, subjectId, classId) {
  return !!(await TeacherAssignment.exists({ teacher: user._id, subject: subjectId, class: classId }));
}
// Classes whose academic data (marks/attendance rosters) the user may read in bulk. TG/student excluded: they go through students.
async function bulkClassAccess(user, classId) {
  if (['tg', 'student'].includes(user.role)) return false;
  return canAccessClass(user, classId);
}
async function announcementFilter(user) {
  if (user.role === 'admin') return {};
  const classes = await classIdsFor(user);
  return { $or: [{ scope: 'institution' }, { scope: 'department', department: user.department }, { scope: { $in: ['class', 'subject'] }, class: { $in: classes } }] };
}
module.exports = { classIdsFor, studentFilter, canAccessStudent, canAccessClass, bulkClassAccess, teaches, announcementFilter };
