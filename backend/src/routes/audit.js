const router = require('express').Router();
const { authenticate, authorize } = require('../middleware/auth');
const asyncHandler = require('../utils/asyncHandler');
const AuditLog = require('../models/AuditLog');
router.use(authenticate, authorize('admin'));
router.get('/', asyncHandler(async (req, res) => {
  const page = Math.max(+req.query.page || 1, 1), limit = 30;
  const [data, total] = await Promise.all([AuditLog.find().populate('actor', 'name role').sort('-createdAt').skip((page - 1) * limit).limit(limit), AuditLog.countDocuments()]);
  res.json({ success: true, data, page, total });
}));
module.exports = router;
