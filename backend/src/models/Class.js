const { Schema, model } = require('mongoose');
const s = new Schema({
  name: { type: String, required: true }, division: { type: String, default: 'A' },
  semester: { type: Number, min: 1, max: 8, required: true },
  department: { type: Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
  academicYear: { type: Schema.Types.ObjectId, ref: 'AcademicYear', required: true },
  inCharge: { type: Schema.Types.ObjectId, ref: 'User', index: true },
  active: { type: Boolean, default: true },
}, { timestamps: true });
s.index({ name: 1, division: 1, academicYear: 1, department: 1 }, { unique: true });
module.exports = model('Class', s);
