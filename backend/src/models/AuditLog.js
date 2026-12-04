const { Schema, model } = require('mongoose');
module.exports = model('AuditLog', new Schema({
  actor: { type: Schema.Types.ObjectId, ref: 'User' }, action: { type: String, required: true },
  entity: String, entityId: Schema.Types.ObjectId, meta: Schema.Types.Mixed,
}, { timestamps: true }));
