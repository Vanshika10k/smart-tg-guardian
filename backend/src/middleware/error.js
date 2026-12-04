const { ZodError } = require('zod');
exports.notFound = (_req, res) => res.status(404).json({ success: false, message: 'Route not found' });
exports.errorHandler = (err, _req, res, _next) => {
  if (err instanceof ZodError) return res.status(400).json({ success: false, message: 'Validation failed', errors: err.issues.map(i => ({ field: i.path.join('.'), message: i.message })) });
  if (err.code === 11000) return res.status(409).json({ success: false, message: 'Duplicate value', fields: Object.keys(err.keyPattern || {}) });
  if (err.name === 'CastError') return res.status(400).json({ success: false, message: 'Invalid id' });
  if (err.name === 'MulterError') return res.status(400).json({ success: false, message: err.code === 'LIMIT_FILE_SIZE' ? 'File too large (max 5 MB)' : err.message });
  const status = err.status || 500;
  if (status === 500) console.error(err);
  res.status(status).json({ success: false, message: status === 500 ? 'Internal server error' : err.message, ...(err.configured === false ? { configured: false } : {}) });
};
