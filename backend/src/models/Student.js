const { Schema, model } = require('mongoose');
module.exports = model('Student', new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  usn: { type: String, required: true, unique: true, uppercase: true, trim: true },
  department: { type: Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
  class: { type: Schema.Types.ObjectId, ref: 'Class', required: true, index: true },
  academicYear: { type: Schema.Types.ObjectId, ref: 'AcademicYear' },
  tg: { type: Schema.Types.ObjectId, ref: 'User', index: true },
  contactNo: String,
  active: { type: Boolean, default: true },
}, { timestamps: true }));
