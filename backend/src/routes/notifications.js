const router = require('express').Router();
const { authenticate } = require('../middleware/auth');
const asyncHandler = require('../utils/asyncHandler');
const Notification = require('../models/Notification');
router.use(authenticate);
router.get('/', asyncHandler(async (req, res) => {
  const [data, unread] = await Promise.all([Notification.find({ user: req.user._id }).sort('-createdAt').limit(30), Notification.countDocuments({ user: req.user._id, read: false })]);
  res.json({ success: true, data, unread });
}));
router.post('/read-all', asyncHandler(async (req, res) => { await Notification.updateMany({ user: req.user._id, read: false }, { read: true }); res.json({ success: true }); }));
router.patch('/:id/read', asyncHandler(async (req, res) => { await Notification.updateOne({ _id: req.params.id, user: req.user._id }, { read: true }); res.json({ success: true }); }));
module.exports = router;
