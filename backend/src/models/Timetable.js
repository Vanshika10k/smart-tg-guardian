const { Schema, model } = require('mongoose');
const s = new Schema({
  class: { type: Schema.Types.ObjectId, ref: 'Class', required: true, index: true },
  day: { type: Number, min: 1, max: 6, required: true }, // 1=Mon .. 6=Sat
  startTime: { type: String, required: true, match: /^\d{2}:\d{2}$/ },
  endTime: { type: String, required: true, match: /^\d{2}:\d{2}$/ },
  subject: { type: Schema.Types.ObjectId, ref: 'Subject', required: true },
  teacher: { type: Schema.Types.ObjectId, ref: 'User' },
  room: String,
}, { timestamps: true });
s.index({ class: 1, day: 1, startTime: 1 }, { unique: true });
module.exports = model('Timetable', s);
