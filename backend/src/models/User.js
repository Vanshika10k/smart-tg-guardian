const { Schema, model } = require('mongoose');
const { ROLES } = require('../utils/roles');
module.exports = model('User', new Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ROLES, required: true, index: true },
  department: { type: Schema.Types.ObjectId, ref: 'Department' },
  phone: String,
  active: { type: Boolean, default: true },
}, { timestamps: true, toJSON: { transform: (_d, r) => { delete r.passwordHash; delete r.__v; return r; } } }));
