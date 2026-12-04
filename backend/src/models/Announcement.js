const { Schema, model } = require('mongoose');
module.exports = model('Announcement', new Schema({
  title: { type: String, required: true }, body: { type: String, required: true },
  author: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  scope: { type: String, enum: ['institution', 'department', 'class', 'subject'], required: true },
  department: { type: Schema.Types.ObjectId, ref: 'Department' },
  class: { type: Schema.Types.ObjectId, ref: 'Class' },
  subject: { type: Schema.Types.ObjectId, ref: 'Subject' },
}, { timestamps: true }));
