const path = require('path');
require('dotenv').config();

const bool = (v, d) => (v === undefined ? d : String(v).toLowerCase() === 'true');
const origins = (process.env.CLIENT_ORIGINS || 'http://localhost:5173').split(',').map((s) => s.trim()).filter(Boolean);

module.exports = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGODB_URI,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1d',
  fileSigningSecret: process.env.FILE_SIGNING_SECRET || process.env.JWT_SECRET,
  signedUrlTtlSeconds: Number(process.env.SIGNED_URL_TTL_SECONDS) || 120,
  clientOrigins: origins,
  clientUrl: process.env.CLIENT_URL || origins[0],
  publicApiUrl: process.env.PUBLIC_API_URL || '',
  storageDriver: process.env.STORAGE_DRIVER || 'local', // local | s3
  uploadDir: process.env.UPLOAD_DIR || path.join(__dirname, '../../private_uploads'),
  s3: { bucket: process.env.S3_BUCKET, region: process.env.AWS_REGION },
  smtp: {
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
    from: process.env.EMAIL_FROM || 'Job Portal <no-reply@jobportal.local>',
  },
  rateLimitEnabled: bool(process.env.RATE_LIMIT_ENABLED, true),
};
