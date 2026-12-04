const { Schema, model } = require('mongoose');
module.exports = model('AcademicYear', new Schema({
  label: { type: String, required: true, unique: true },
  startDate: Date, endDate: Date, current: { type: Boolean, default: false },
}, { timestamps: true }));
