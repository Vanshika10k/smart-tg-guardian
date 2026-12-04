const Notification = require('../models/Notification');
module.exports = (user, title, body, link) =>
  Notification.create({ user, title, body, link }).catch(e => console.error('notify failed', e.message));
