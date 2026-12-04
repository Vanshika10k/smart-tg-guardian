const AuditLog = require('../models/AuditLog');
module.exports = (actor, action, entity, entityId, meta) =>
  AuditLog.create({ actor: actor?._id, action, entity, entityId, meta }).catch(e => console.error('audit failed', e.message));
