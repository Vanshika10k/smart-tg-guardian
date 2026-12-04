const { Schema, model } = require('mongoose');
module.exports = model('MentoringSession', new Schema({
  student: { type: Schema.Types.ObjectId, ref: 'Student', required: true, index: true },
  tg: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  scheduledAt: { type: Date, required: true },
  agenda: String, remarks: String, concerns: String,
  followUps: [{ action: String, due: Date, done: { type: Boolean, default: false } }],
  status: { type: String, enum: ['scheduled', 'completed', 'cancelled'], default: 'scheduled' },
}, { timestamps: true }));
