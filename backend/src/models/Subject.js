const { Schema, model } = require('mongoose');
module.exports = model('Subject', new Schema({
  code: { type: String, required: true, unique: true, uppercase: true },
  name: { type: String, required: true },
  department: { type: Schema.Types.ObjectId, ref: 'Department', required: true },
  semester: { type: Number, min: 1, max: 8 },
  maxMarks: { ca1: { type: Number, default: 20 }, ca2: { type: Number, default: 20 }, ta: { type: Number, default: 10 }, endSem: { type: Number, default: 50 } },
}, { timestamps: true }));
