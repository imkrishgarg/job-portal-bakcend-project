const path = require('path');
require('dotenv').config();

const bool = (v, d) => (v === undefined ? d : String(v).toLowerCase() === 'true');
const renderUrl = process.env.RENDER_EXTERNAL_URL;
const origins = (process.env.CLIENT_ORIGINS || renderUrl || 'http://localhost:5173').split(',').map((s) => s.trim()).filter(Boolean);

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
  publicApiUrl: process.env.PUBLIC_API_URL || renderUrl || '',
  serveClient: bool(process.env.SERVE_CLIENT, false),
  storageDriver: process.env.STORAGE_DRIVER || 'local', // local | s3 | mongodb
  uploadDir: process.env.UPLOAD_DIR || path.join(__dirname, '../../private_uploads'),
  s3: { bucket: process.env.S3_BUCKET, region: process.env.AWS_REGION },
  smtp: {
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
    from: process.env.EMAIL_FROM || 'Job Portal <no-reply@jobportal.local>',
  },
  openai: {
    apiKey: process.env.OPENAI_API_KEY,
    model: process.env.OPENAI_MODEL, // no default on purpose: pick a current model from your OpenAI dashboard
    maxOutputTokens: Number(process.env.OPENAI_MAX_OUTPUT_TOKENS) || 1500,
    timeoutMs: Number(process.env.OPENAI_TIMEOUT_MS) || 30000,
    ratePerHour: Number(process.env.AI_RATE_LIMIT_PER_HOUR) || 20,
  },
  rateLimitEnabled: bool(process.env.RATE_LIMIT_ENABLED, true),
};
