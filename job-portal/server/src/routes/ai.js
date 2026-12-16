const router = require('express').Router();
const { body, param } = require('express-validator');
const rateLimit = require('express-rate-limit');
const Job = require('../models/Job');
const FileAsset = require('../models/FileAsset');
const CandidateProfile = require('../models/CandidateProfile');
const env = require('../config/env');
const { authenticate, requireRole } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { ApiError, notFound } = require('../utils/ApiError');
const { asyncHandler } = require('../utils/helpers');
const { ROLES, JOB_STATUS } = require('../utils/constants');
const { recruiterApplicationOr404 } = require('../services/access');
const storage = require('../services/storage');
const { extractText } = require('../services/resumeText');
const ai = require('../services/ai');

router.use(authenticate);

// Each AI call costs money, so limit calls per signed-in user (not per IP).
const aiLimiter = env.rateLimitEnabled
  ? rateLimit({ windowMs: 60 * 60 * 1000, max: env.openai.ratePerHour, keyGenerator: (req) => String(req.user._id), standardHeaders: true, legacyHeaders: false, message: { error: 'AI usage limit reached, try again later' } })
  : (_req, _res, next) => next();

const requireAi = (_req, _res, next) => (ai.isConfigured() ? next() : next(new ApiError(503, 'AI features are not enabled on this server')));

const textOf = async (file) => {
  let buffer;
  try {
    buffer = await storage.read(file.key);
  } catch (err) {
    if (err.code === 'ENOENT' || err.name === 'NoSuchKey') {
      throw new ApiError(410, 'This resume file is missing from storage. The candidate needs to upload it again.');
    }
    throw new ApiError(503, 'Resume storage is temporarily unavailable. Please try again later.');
  }
  let text = '';
  try {
    text = await extractText(buffer, file.mime);
  } catch {
    throw new ApiError(422, 'Could not open this resume. Try an unlocked PDF or DOCX file.');
  }
  if (text.length < 50) throw new ApiError(422, 'This resume has too little readable text. Upload a PDF or DOCX with at least 50 characters of selectable text.');
  return text;
};

// ---- POST /api/ai/resume-match : a candidate checks their own resume against an open job ----
router.post(
  '/resume-match',
  requireRole(ROLES.CANDIDATE),
  [body('jobId').isMongoId(), body('resumeId').isMongoId()],
  validate,
  requireAi,
  aiLimiter,
  asyncHandler(async (req, res) => {
    const job = await Job.findOne({ _id: req.body.jobId, status: JOB_STATUS.APPROVED });
    if (!job) throw notFound('Job');
    const profile = await CandidateProfile.findOne({ userId: req.user._id });
    const resume = profile?.resumes.id(req.body.resumeId); // must be one of THIS candidate's resumes
    if (!resume) throw new ApiError(400, 'Select one of your uploaded resumes');
    const file = await FileAsset.findOne({ _id: resume.fileId, ownerId: req.user._id });
    if (!file) throw notFound('Resume');
    res.json({ analysis: await ai.analyzeFit(job, await textOf(file)) });
  })
);

// ---- POST /api/ai/applications/:id/match : the recruiter who owns the job analyses an applicant ----
router.post(
  '/applications/:id/match',
  requireRole(ROLES.RECRUITER),
  param('id').isMongoId(),
  validate,
  requireAi,
  aiLimiter,
  asyncHandler(async (req, res) => {
    const { app, job } = await recruiterApplicationOr404(req.params.id, req.user);
    if (!app) throw notFound('Application');
    const file = await FileAsset.findById(app.resumeFileId);
    if (!file) throw notFound('Resume');
    res.json({ analysis: await ai.analyzeFit(job, await textOf(file)) });
  })
);
module.exports = router;
