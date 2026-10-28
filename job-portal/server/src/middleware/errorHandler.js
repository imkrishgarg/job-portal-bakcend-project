const multer = require('multer');

const notFoundHandler = (_req, res) => res.status(404).json({ error: 'Route not found' });

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, _req, res, _next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'File too large (max 2 MB)' });
    return res.status(400).json({ error: err.message });
  }
  if (err.name === 'CastError') return res.status(400).json({ error: 'Invalid identifier' });
  if (err.name === 'ValidationError') return res.status(400).json({ error: 'Validation failed', details: Object.values(err.errors).map((e) => ({ field: e.path, message: e.message })) });
  if (err.code === 11000) return res.status(409).json({ error: 'Duplicate value' });
  if (err.status) return res.status(err.status).json({ error: err.message, ...(err.details && { details: err.details }) });
  console.error(err); // eslint-disable-line no-console
  res.status(500).json({ error: 'Internal server error' });
};
module.exports = { notFoundHandler, errorHandler };
