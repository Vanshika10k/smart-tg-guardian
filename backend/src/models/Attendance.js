const { Schema, model } = require('mongoose');
const s = new Schema({
  student: { type: Schema.Types.ObjectId, ref: 'Student', required: true },
  subject: { type: Schema.Types.ObjectId, ref: 'Subject', required: true },
  class: { type: Schema.Types.ObjectId, ref: 'Class', required: true },
  date: { type: Date, required: true },
  session: { type: Number, default: 1 },
  status: { type: String, enum: ['present', 'absent', 'late'], required: true },
  markedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  history: [{ status: String, by: { type: Schema.Types.ObjectId, ref: 'User' }, at: Date }],
}, { timestamps: true });
s.index({ student: 1, subject: 1, date: 1, session: 1 }, { unique: true });
module.exports = model('Attendance', s);
