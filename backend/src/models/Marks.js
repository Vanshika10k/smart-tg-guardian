const { Schema, model } = require('mongoose');
const s = new Schema({
  student: { type: Schema.Types.ObjectId, ref: 'Student', required: true },
  subject: { type: Schema.Types.ObjectId, ref: 'Subject', required: true },
  class: { type: Schema.Types.ObjectId, ref: 'Class', required: true },
  ca1: { type: Number, min: 0 }, ca2: { type: Number, min: 0 }, ta: { type: Number, min: 0 }, endSem: { type: Number, min: 0 },
  enteredBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });
s.index({ student: 1, subject: 1 }, { unique: true });
module.exports = model('Marks', s);
