const router = require('express').Router();
const { body, query, param } = require('express-validator');
const Job = require('../models/Job');
const Application = require('../models/Application');
const CandidateProfile = require('../models/CandidateProfile');
const { authenticate, requireRole } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { notFound, ApiError } = require('../utils/ApiError');
const { asyncHandler, escapeRegex, normalizeSkills, paginate } = require('../utils/helpers');
const { ROLES, JOB_STATUS, WORK_MODES, STAGES } = require('../utils/constants');
const { ownedJobOr404 } = require('../services/access');
const { skillMatchScore } = require('../services/scoring');

router.use(authenticate);

const idParam = param('id').isMongoId().withMessage('Invalid id');

// ---- GET /api/jobs : faceted search (approved, open jobs only) ----
router.get(
  '/',
  [
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 50 }),
    query('minExp').optional().isFloat({ min: 0 }),
    query('workMode').optional().isIn(WORK_MODES),
    query('ctc').optional().matches(/^\d+(\.\d+)?(-\d+(\.\d+)?)?$/).withMessage('ctc must be a number or a min-max band, e.g. 10-20'),
    query('role').optional().isString().isLength({ max: 100 }),
    query('location').optional().isString().isLength({ max: 100 }),
    query('skills').optional().isString().isLength({ max: 500 }),
  ],
  validate,
  asyncHandler(async (req, res) => {
    const { role, location, minExp, ctc, skills, workMode } = req.query;
    const filter = { status: JOB_STATUS.APPROVED, $or: [{ deadline: null }, { deadline: { $gte: new Date() } }] };
    if (role) filter.title = new RegExp(escapeRegex(role), 'i'); // "role" = job title
    if (location) filter.location = new RegExp(`^${escapeRegex(location)}`, 'i');
    if (workMode) filter.workMode = workMode;
    if (minExp !== undefined) filter.minExp = { $lte: Number(minExp) }; // candidate's years of experience
    if (ctc) {
      const [lo, hi = lo] = ctc.split('-').map(Number); // band overlap with the job's ctcRange
      filter['ctcRange.min'] = { $lte: hi };
      filter['ctcRange.max'] = { $gte: lo };
    }
    const skillList = skills ? normalizeSkills(skills.split(',')) : [];
    if (skillList.length) filter.skills = { $all: skillList };

    const { page, limit, skip } = paginate(req.query);
    const [data, total] = await Promise.all([
      Job.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).populate('companyId', 'name').lean(),
      Job.countDocuments(filter),
    ]);
    res.json({ data, page, limit, total, totalPages: Math.ceil(total / limit) });
  })
);

// ---- recruiter's own jobs ----
router.get('/mine', requireRole(ROLES.RECRUITER), asyncHandler(async (req, res) => {
  const jobs = await Job.find({ recruiterId: req.user._id }).sort({ createdAt: -1 }).lean();
  const counts = await Application.aggregate([
    { $match: { jobId: { $in: jobs.map((j) => j._id) } } },
    { $group: { _id: '$jobId', applicants: { $sum: 1 } } },
  ]);
  const byJob = Object.fromEntries(counts.map((c) => [String(c._id), c.applicants]));
  res.json({ data: jobs.map((j) => ({ ...j, applicants: byJob[String(j._id)] || 0 })) });
}));

const jobBody = (required) => {
  const opt = (c) => (required ? c : c.optional());
  return [
    opt(body('title')).isString().trim().notEmpty().isLength({ max: 150 }),
    opt(body('description')).isString().trim().notEmpty().isLength({ max: 10000 }),
    opt(body('skills')).isArray({ min: 1, max: 30 }).withMessage('At least one skill is required'),
    body('skills.*').optional().isString().trim().notEmpty(),
    opt(body('location')).isString().trim().notEmpty().isLength({ max: 100 }),
    opt(body('workMode')).isIn(WORK_MODES),
    body('minExp').optional().isFloat({ min: 0, max: 60 }),
    body('ctcRange.min').optional().isFloat({ min: 0 }),
    body('ctcRange.max').optional().isFloat({ min: 0 }).custom((v, { req }) => req.body.ctcRange?.min === undefined || Number(v) >= Number(req.body.ctcRange.min)).withMessage('ctcRange.max must be >= ctcRange.min'),
    body('deadline').optional({ nullable: true }).isISO8601().withMessage('deadline must be an ISO date'),
  ];
};
const JOB_FIELDS = ['title', 'description', 'skills', 'location', 'workMode', 'minExp', 'ctcRange', 'deadline'];
const pick = (src) => Object.fromEntries(JOB_FIELDS.filter((k) => src[k] !== undefined).map((k) => [k, src[k]]));

// ---- POST /api/jobs (recruiter only) : created as "pending" until an admin approves ----
router.post('/', requireRole(ROLES.RECRUITER), jobBody(true), validate, asyncHandler(async (req, res) => {
  const job = await Job.create({
    ...pick(req.body),
    recruiterId: req.user._id,
    companyId: req.user.companyId,
    status: JOB_STATUS.PENDING,
  });
  res.status(201).json({ job });
}));

// ---- GET /api/jobs/:id ----
router.get('/:id', idParam, validate, asyncHandler(async (req, res) => {
  const job = await Job.findById(req.params.id).populate('companyId', 'name').lean();
  if (!job) throw notFound('Job');
  const isOwner = String(job.recruiterId) === String(req.user._id);
  const visible = req.user.role === ROLES.ADMIN || isOwner || job.status === JOB_STATUS.APPROVED;
  if (!visible) throw notFound('Job');
  let hasApplied;
  if (req.user.role === ROLES.CANDIDATE) hasApplied = !!(await Application.exists({ jobId: job._id, candidateId: req.user._id }));
  res.json({ job, ...(hasApplied !== undefined && { hasApplied }) });
}));

// ---- PATCH /api/jobs/:id (owner only) ----
router.patch('/:id', requireRole(ROLES.RECRUITER), idParam, jobBody(false), validate, asyncHandler(async (req, res) => {
  const job = await ownedJobOr404(req.params.id, req.user);
  if (!job) throw notFound('Job');
  if ([JOB_STATUS.CLOSED, JOB_STATUS.REJECTED].includes(job.status)) throw new ApiError(409, `A ${job.status} job cannot be edited`);
  job.set(pick(req.body)); // status, recruiterId, companyId can never be set from the body
  await job.save();
  res.json({ job });
}));

// ---- PATCH /api/jobs/:id/close (owner only) ----
router.patch('/:id/close', requireRole(ROLES.RECRUITER), idParam, validate, asyncHandler(async (req, res) => {
  const job = await ownedJobOr404(req.params.id, req.user);
  if (!job) throw notFound('Job');
  if (job.status === JOB_STATUS.CLOSED) throw new ApiError(409, 'Job is already closed');
  job.status = JOB_STATUS.CLOSED;
  await job.save();
  res.json({ job });
}));

// ---- GET /api/jobs/:id/applicants (recruiter of that job only), ranked by skill match ----
router.get(
  '/:id/applicants',
  requireRole(ROLES.RECRUITER),
  [idParam, query('stage').optional().isIn(STAGES), query('page').optional().isInt({ min: 1 }), query('limit').optional().isInt({ min: 1, max: 50 })],
  validate,
  asyncHandler(async (req, res) => {
    const job = await ownedJobOr404(req.params.id, req.user);
    if (!job) throw notFound('Job');
    const filter = { jobId: job._id, ...(req.query.stage && { stage: req.query.stage }) };
    const apps = await Application.find(filter).populate('candidateId', 'name email').lean();
    const profiles = await CandidateProfile.find({ userId: { $in: apps.map((a) => a.candidateId._id) } }).lean();
    const profileByUser = Object.fromEntries(profiles.map((p) => [String(p.userId), p]));

    const ranked = apps
      .map((a) => {
        const p = profileByUser[String(a.candidateId._id)] || {};
        return {
          id: a._id,
          candidate: {
            id: a.candidateId._id, name: a.candidateId.name, email: a.candidateId.email,
            headline: p.headline, skills: p.skills || [], experienceYears: p.experienceYears,
            education: p.education || [], expectedCtc: p.expectedCtc, portfolioLinks: p.portfolioLinks || [],
          },
          matchScore: skillMatchScore(job.skills, p.skills),
          stage: a.stage,
          stageHistory: a.stageHistory,
          coverNote: a.coverNote,
          resumeUrl: a.resumeUrl,
          recruiterNotes: a.recruiterNotes,
          appliedAt: a.createdAt,
        };
      })
      .sort((x, y) => y.matchScore - x.matchScore || new Date(x.appliedAt) - new Date(y.appliedAt));

    const { page, limit, skip } = paginate(req.query);
    res.json({ job: { id: job._id, title: job.title, skills: job.skills }, data: ranked.slice(skip, skip + limit), page, limit, total: ranked.length, totalPages: Math.ceil(ranked.length / limit) });
  })
);
module.exports = router;
