const router = require('express').Router();
const multer = require('multer');
const crypto = require('crypto');
const { param } = require('express-validator');
const FileAsset = require('../models/FileAsset');
const CandidateProfile = require('../models/CandidateProfile');
const User = require('../models/User');
const env = require('../config/env');
const { authenticate, requireRole } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { ApiError, notFound } = require('../utils/ApiError');
const { asyncHandler } = require('../utils/helpers');
const { ROLES } = require('../utils/constants');
const storage = require('../services/storage');
const tokens = require('../services/fileTokens');
const { canAccessFile } = require('../services/access');

const MAX_BYTES = 2 * 1024 * 1024; // spec: maximum 2 MB
const TYPES = {
  'application/pdf': { ext: '.pdf', magic: Buffer.from('%PDF-') },
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': { ext: '.docx', magic: Buffer.from([0x50, 0x4b, 0x03, 0x04]) },
};

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES, files: 1 },
  fileFilter: (_req, file, cb) =>
    TYPES[file.mimetype] ? cb(null, true) : cb(new ApiError(400, 'Only PDF or DOCX files are allowed')),
});

// ---- POST /api/uploads/resume ----
// Server-side validation: declared mime type, extension, size, and file signature (magic bytes).
router.post('/uploads/resume', authenticate, requireRole(ROLES.CANDIDATE), upload.single('resume'), asyncHandler(async (req, res) => {
  const file = req.file;
  if (!file) throw new ApiError(400, 'No file uploaded (field name: resume)');
  const type = TYPES[file.mimetype];
  if (!file.originalname.toLowerCase().endsWith(type.ext)) throw new ApiError(400, 'File extension does not match its type');
  if (!file.buffer.subarray(0, type.magic.length).equals(type.magic)) throw new ApiError(400, 'File content does not match its declared type');

  const key = `${crypto.randomBytes(24).toString('hex')}${type.ext}`; // unguessable, independent of user input
  await storage.put(key, file.buffer, file.mimetype);
  const asset = await FileAsset.create({ ownerId: req.user._id, key, name: file.originalname.slice(0, 200), mime: file.mimetype, size: file.size });
  const profile = await CandidateProfile.findOneAndUpdate(
    { userId: req.user._id },
    { $push: { resumes: { fileId: asset._id, url: `/api/files/${asset._id}`, name: asset.name } } },
    { upsert: true, new: true }
  );
  res.status(201).json({ resume: profile.resumes[profile.resumes.length - 1] });
}));

const idParam = param('id').isMongoId().withMessage('Invalid id');

// ---- GET /api/files/:id/link : returns a short-lived signed URL (after an ownership check) ----
router.get('/files/:id/link', authenticate, idParam, validate, asyncHandler(async (req, res) => {
  const file = await FileAsset.findById(req.params.id);
  if (!file || !(await canAccessFile(req.user, file))) throw notFound('File');
  const ttl = env.signedUrlTtlSeconds;
  const s3Url = await storage.presign(file.key, { name: file.name, expiresIn: ttl });
  let url = s3Url;
  if (!url) {
    const base = env.publicApiUrl || `${req.protocol}://${req.get('host')}`;
    const { uid, exp, sig } = tokens.sign(file._id, req.user._id, ttl);
    url = `${base}/api/files/${file._id}?uid=${uid}&exp=${exp}&sig=${sig}`;
  }
  res.json({ url, expiresInSeconds: ttl });
}));

// ---- GET /api/files/:id : access-controlled download ----
// Authorized either with a Bearer token or with a valid short-lived signature issued above.
// Either way ownership is re-checked, so a leaked or stale link cannot widen access.
router.get('/files/:id', idParam, validate, asyncHandler(async (req, res) => {
  let user;
  if (req.query.sig) {
    if (!tokens.verify(req.params.id, req.query)) throw new ApiError(403, 'Link is invalid or expired');
    user = await User.findById(req.query.uid);
    if (!user || !user.isActive) throw new ApiError(403, 'Link is invalid or expired');
  } else {
    await new Promise((resolve, reject) => authenticate(req, res, (e) => (e ? reject(e) : resolve())));
    user = req.user;
  }
  const file = await FileAsset.findById(req.params.id);
  if (!file || !(await canAccessFile(user, file))) throw notFound('File');

  const s3Url = await storage.presign(file.key, { name: file.name, expiresIn: env.signedUrlTtlSeconds });
  if (s3Url) return res.redirect(302, s3Url);
  res.set({
    'Content-Type': file.mime,
    'Content-Disposition': `attachment; filename="${encodeURIComponent(file.name)}"`,
    'Cache-Control': 'private, no-store',
  });
  storage.stream(file.key).on('error', () => res.destroy()).pipe(res);
}));
module.exports = router;
