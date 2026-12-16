const router = require('express').Router();
const { body, param } = require('express-validator');
const Job = require('../models/Job');
const Application = require('../models/Application');
const { availableResumeIds } = require('../services/storage');
const User = require('../models/User');
const Company = require('../models/Company');
const CandidateProfile = require('../models/CandidateProfile');
const { authenticate, requireRole } = require('../middleware/auth');
const { applyLimiter } = require('../middleware/rateLimit');
const validate = require('../middleware/validate');
const { ApiError, notFound } = require('../utils/ApiError');
const { asyncHandler } = require('../utils/helpers');
const { ROLES, JOB_STATUS, STAGES, TRANSITIONS } = require('../utils/constants');
const { recruiterApplicationOr404 } = require('../services/access');
const mailer = require('../services/mailer');

router.use(authenticate);
const idParam = param('id').isMongoId().withMessage('Invalid id');

// ---- POST /api/applications : one-click apply (candidate) ----
router.post(
  '/',
  requireRole(ROLES.CANDIDATE),
  applyLimiter,
  [
    body('jobId').isMongoId(),
    body('resumeId').isMongoId().withMessage('resumeId must be the id of one of your uploaded resumes'),
    body('coverNote').optional().isString().isLength({ max: 2000 }),
  ],
  validate,
  asyncHandler(async (req, res) => {
    const job = await Job.findById(req.body.jobId);
    const open = job && job.status === JOB_STATUS.APPROVED && (!job.deadline || job.deadline >= new Date());
    if (!open) throw notFound('Job'); // pending/closed/rejected jobs are not discoverable by candidates

    const profile = await CandidateProfile.findOne({ userId: req.user._id });
    const resume = profile?.resumes.id(req.body.resumeId); // must belong to THIS candidate's profile
    if (!resume) throw new ApiError(400, 'Select one of your uploaded resumes');
    if (!(await availableResumeIds(req.user._id, [resume])).size) {
      throw new ApiError(410, 'This resume file is missing. Upload it again before applying.');
    }

    try {
      const app = await Application.create({
        jobId: job._id,
        candidateId: req.user._id,
        resumeUrl: resume.url,
        resumeFileId: resume.fileId,
        coverNote: req.body.coverNote || '',
        stage: 'applied',
        stageHistory: [{ stage: 'applied', changedBy: req.user._id }],
      });
      res.status(201).json({ application: app });
    } catch (err) {
      if (err.code === 11000) throw new ApiError(409, 'You have already applied to this job'); // unique {jobId, candidateId}
      throw err;
    }
  })
);

// ---- GET /api/applications/me : candidate's own tracker (recruiter notes are never exposed) ----
router.get('/me', requireRole(ROLES.CANDIDATE), asyncHandler(async (req, res) => {
  const data = await Application.find({ candidateId: req.user._id })
    .select('-recruiterNotes -resumeFileId')
    .sort({ createdAt: -1 })
    .populate({ path: 'jobId', select: 'title location workMode status companyId', populate: { path: 'companyId', select: 'name' } })
    .lean();
  res.json({ data });
}));

// ---- PATCH /api/applications/:id/stage : recruiter of the job only, valid transitions only ----
router.patch(
  '/:id/stage',
  requireRole(ROLES.RECRUITER),
  [idParam, body('stage').isIn(STAGES).withMessage(`stage must be one of: ${STAGES.join(', ')}`), body('note').optional().isString().isLength({ max: 500 })],
  validate,
  asyncHandler(async (req, res) => {
    const { app, job } = await recruiterApplicationOr404(req.params.id, req.user);
    if (!app) throw notFound('Application');
    const next = req.body.stage;
    if (!TRANSITIONS[app.stage].includes(next)) {
      throw new ApiError(409, `Invalid transition: ${app.stage} -> ${next}`, { allowed: TRANSITIONS[app.stage] });
    }
    // Conditional update on the current stage: two concurrent changes cannot both succeed.
    const updated = await Application.findOneAndUpdate(
      { _id: app._id, stage: app.stage },
      { $set: { stage: next }, $push: { stageHistory: { stage: next, changedBy: req.user._id, note: req.body.note } } },
      { new: true }
    );
    if (!updated) throw new ApiError(409, 'Application stage changed concurrently, reload and retry');

    const [candidate, company] = await Promise.all([User.findById(app.candidateId), Company.findById(job.companyId)]);
    if (candidate) await mailer.send(candidate.email, 'stageChange', { candidateName: candidate.name, jobTitle: job.title, companyName: company?.name, stage: next, note: req.body.note });
    res.json({ application: updated });
  })
);

// ---- POST /api/applications/:id/notes : internal recruiter notes ----
router.post(
  '/:id/notes',
  requireRole(ROLES.RECRUITER),
  [idParam, body('text').isString().trim().notEmpty().isLength({ max: 2000 })],
  validate,
  asyncHandler(async (req, res) => {
    const { app } = await recruiterApplicationOr404(req.params.id, req.user);
    if (!app) throw notFound('Application');
    app.recruiterNotes.push({ text: req.body.text, authorId: req.user._id });
    await app.save();
    res.status(201).json({ recruiterNotes: app.recruiterNotes });
  })
);
module.exports = router;
