const { Schema, model } = require('mongoose');
module.exports = model('StudentPortfolio', new Schema({
  student: { type: Schema.Types.ObjectId, ref: 'Student', required: true, index: true },
  type: { type: String, enum: ['project', 'achievement', 'certificate', 'activity'], required: true },
  title: { type: String, required: true, maxlength: 200 },
  description: { type: String, maxlength: 2000 },
  date: Date, link: String,
}, { timestamps: true }));
