const { Schema, model } = require('mongoose');
module.exports = model('LeaveApplication', new Schema({
  student: { type: Schema.Types.ObjectId, ref: 'Student', required: true, index: true },
  class: { type: Schema.Types.ObjectId, ref: 'Class', required: true, index: true },
  fromDate: { type: Date, required: true }, toDate: { type: Date, required: true },
  reason: { type: String, required: true, maxlength: 1000 },
  status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
  remarks: String, decidedBy: { type: Schema.Types.ObjectId, ref: 'User' }, decidedAt: Date,
}, { timestamps: true }));
