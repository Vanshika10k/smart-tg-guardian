const { Schema, model } = require('mongoose');
const s = new Schema({
  teacher: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  subject: { type: Schema.Types.ObjectId, ref: 'Subject', required: true },
  class: { type: Schema.Types.ObjectId, ref: 'Class', required: true, index: true },
}, { timestamps: true });
s.index({ subject: 1, class: 1 }, { unique: true });
module.exports = model('TeacherAssignment', s);
