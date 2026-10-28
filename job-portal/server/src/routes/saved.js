const router = require('express').Router();
const { body, param } = require('express-validator');
const SavedJob = require('../models/SavedJob');
const JobAlert = require('../models/JobAlert');
const Job = require('../models/Job');
const { authenticate, requireRole } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { notFound, ApiError } = require('../utils/ApiError');
const { asyncHandler } = require('../utils/helpers');
const { ROLES, JOB_STATUS, WORK_MODES } = require('../utils/constants');

// Guards are scoped by path: this router is mounted at /api and must not guard unrelated routes.
const candidateOnly = [authenticate, requireRole(ROLES.CANDIDATE)];
router.use('/saved-jobs', candidateOnly);
router.use('/alerts', candidateOnly);

// ---- saved jobs ----
router.get('/saved-jobs', asyncHandler(async (req, res) => {
  const rows = await SavedJob.find({ userId: req.user._id }).sort({ createdAt: -1 })
    .populate({ path: 'jobId', populate: { path: 'companyId', select: 'name' } }).lean();
  res.json({ data: rows.filter((r) => r.jobId).map((r) => ({ savedAt: r.createdAt, job: r.jobId })) });
}));

router.post('/saved-jobs/:jobId', param('jobId').isMongoId(), validate, asyncHandler(async (req, res) => {
  const job = await Job.findOne({ _id: req.params.jobId, status: JOB_STATUS.APPROVED });
  if (!job) throw notFound('Job');
  await SavedJob.updateOne({ userId: req.user._id, jobId: job._id }, { $setOnInsert: { userId: req.user._id, jobId: job._id } }, { upsert: true });
  res.status(201).json({ saved: true });
}));

router.delete('/saved-jobs/:jobId', param('jobId').isMongoId(), validate, asyncHandler(async (req, res) => {
  await SavedJob.deleteOne({ userId: req.user._id, jobId: req.params.jobId }); // scoped to the caller
  res.json({ saved: false });
}));

// ---- job alerts (e-mailed when a matching job is approved) ----
router.get('/alerts', asyncHandler(async (req, res) => {
  res.json({ data: await JobAlert.find({ userId: req.user._id }).sort({ createdAt: -1 }).lean() });
}));

router.post(
  '/alerts',
  [
    body('role').optional().isString().trim().isLength({ max: 100 }),
    body('location').optional().isString().trim().isLength({ max: 100 }),
    body('workMode').optional().isIn(WORK_MODES),
    body('skills').optional().isArray({ max: 20 }),
    body('skills.*').isString().trim().notEmpty(),
  ],
  validate,
  asyncHandler(async (req, res) => {
    const { role, location, workMode, skills } = req.body;
    if (!role && !location && !workMode && !(skills || []).length) throw new ApiError(400, 'Provide at least one alert criterion');
    if ((await JobAlert.countDocuments({ userId: req.user._id })) >= 10) throw new ApiError(409, 'Alert limit reached (10)');
    const alert = await JobAlert.create({ userId: req.user._id, role, location, workMode, skills });
    res.status(201).json({ alert });
  })
);

router.delete('/alerts/:id', param('id').isMongoId(), validate, asyncHandler(async (req, res) => {
  const alert = await JobAlert.findOneAndDelete({ _id: req.params.id, userId: req.user._id });
  if (!alert) throw notFound('Alert');
  res.json({ deleted: true });
}));
module.exports = router;
