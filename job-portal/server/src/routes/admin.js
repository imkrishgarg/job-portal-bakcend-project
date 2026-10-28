const router = require('express').Router();
const { body, param, query } = require('express-validator');
const Job = require('../models/Job');
const User = require('../models/User');
const Application = require('../models/Application');
const { authenticate, requireRole } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { notFound, ApiError } = require('../utils/ApiError');
const { asyncHandler, escapeRegex, paginate } = require('../utils/helpers');
const { ROLES, JOB_STATUS } = require('../utils/constants');
const mailer = require('../services/mailer');
const { notifyAlertMatches } = require('../services/alerts');

router.use(authenticate, requireRole(ROLES.ADMIN));
const idParam = param('id').isMongoId().withMessage('Invalid id');

// ---- job moderation ----
router.get('/jobs', [query('status').optional().isIn(Object.values(JOB_STATUS)), query('page').optional().isInt({ min: 1 })], validate, asyncHandler(async (req, res) => {
  const filter = { status: req.query.status || JOB_STATUS.PENDING };
  const { page, limit, skip } = paginate(req.query);
  const [data, total] = await Promise.all([
    Job.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate('companyId', 'name').populate('recruiterId', 'name email').lean(),
    Job.countDocuments(filter),
  ]);
  res.json({ data, page, limit, total, totalPages: Math.ceil(total / limit) });
}));

const decide = (approved) => asyncHandler(async (req, res) => {
  // Atomic: only a pending job can be decided.
  const job = await Job.findOneAndUpdate(
    { _id: req.params.id, status: JOB_STATUS.PENDING },
    { $set: { status: approved ? JOB_STATUS.APPROVED : JOB_STATUS.REJECTED } },
    { new: true }
  );
  if (!job) {
    if (await Job.exists({ _id: req.params.id })) throw new ApiError(409, 'Only pending jobs can be approved or rejected');
    throw notFound('Job');
  }
  const recruiter = await User.findById(job.recruiterId);
  if (recruiter) await mailer.send(recruiter.email, 'jobDecision', { recruiterName: recruiter.name, jobTitle: job.title, approved });
  const alertsSent = approved ? await notifyAlertMatches(job) : 0;
  res.json({ job, alertsSent });
});
router.patch('/jobs/:id/approve', idParam, validate, decide(true));
router.patch('/jobs/:id/reject', idParam, validate, decide(false));

// ---- user management ----
router.get('/users', [query('role').optional().isIn(Object.values(ROLES)), query('q').optional().isString().isLength({ max: 100 }), query('page').optional().isInt({ min: 1 })], validate, asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.role) filter.role = req.query.role;
  if (req.query.q) { const rx = new RegExp(escapeRegex(req.query.q), 'i'); filter.$or = [{ name: rx }, { email: rx }]; }
  const { page, limit, skip } = paginate(req.query);
  const [data, total] = await Promise.all([User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(), User.countDocuments(filter)]);
  res.json({ data, page, limit, total, totalPages: Math.ceil(total / limit) });
}));

router.patch('/users/:id', [idParam, body('isActive').isBoolean().withMessage('isActive must be a boolean')], validate, asyncHandler(async (req, res) => {
  if (String(req.params.id) === String(req.user._id)) throw new ApiError(400, 'You cannot change your own account status');
  const user = await User.findByIdAndUpdate(req.params.id, { $set: { isActive: req.body.isActive } }, { new: true });
  if (!user) throw notFound('User');
  res.json({ user });
}));

// ---- GET /api/admin/analytics : platform analytics via aggregation ----
router.get('/analytics', asyncHandler(async (_req, res) => {
  const [users, jobs, apps, topSkills] = await Promise.all([
    User.aggregate([{ $group: { _id: '$role', count: { $sum: 1 } } }]),
    Job.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Application.aggregate([{ $group: { _id: '$stage', count: { $sum: 1 } } }]),
    Job.aggregate([{ $match: { status: JOB_STATUS.APPROVED } }, { $unwind: '$skills' }, { $group: { _id: '$skills', jobs: { $sum: 1 } } }, { $sort: { jobs: -1 } }, { $limit: 10 }]),
  ]);
  const map = (rows) => Object.fromEntries(rows.map((r) => [r._id, r.count]));
  const sum = (m) => Object.values(m).reduce((a, b) => a + b, 0);
  const [u, j, a] = [map(users), map(jobs), map(apps)];
  res.json({ users: { total: sum(u), byRole: u }, jobs: { total: sum(j), byStatus: j }, applications: { total: sum(a), byStage: a }, topSkills: topSkills.map((s) => ({ skill: s._id, jobs: s.jobs })) });
}));
module.exports = router;
