const router = require('express').Router();
const Job = require('../models/Job');
const Application = require('../models/Application');
const { authenticate, requireRole } = require('../middleware/auth');
const { asyncHandler } = require('../utils/helpers');
const { ROLES, STAGES } = require('../utils/constants');

router.use(authenticate, requireRole(ROLES.RECRUITER));

// ---- GET /api/recruiter/analytics : funnel reporting via aggregation pipelines ----
router.get('/analytics', asyncHandler(async (req, res) => {
  const jobs = await Job.find({ recruiterId: req.user._id }).select('title status').lean();
  const jobIds = jobs.map((j) => j._id);
  const match = { $match: { jobId: { $in: jobIds } } };

  const [current, reached, perJob] = await Promise.all([
    Application.aggregate([match, { $group: { _id: '$stage', count: { $sum: 1 } } }]),
    // Funnel: how many applications ever reached each stage (from stageHistory).
    Application.aggregate([match, { $unwind: '$stageHistory' }, { $group: { _id: '$stageHistory.stage', apps: { $addToSet: '$_id' } } }, { $project: { count: { $size: '$apps' } } }]),
    Application.aggregate([match, { $group: { _id: { jobId: '$jobId', stage: '$stage' }, count: { $sum: 1 } } }]),
  ]);
  const toMap = (rows) => Object.fromEntries(rows.map((r) => [r._id, r.count]));
  const cur = toMap(current);
  const rea = toMap(reached);
  const total = Object.values(cur).reduce((a, b) => a + b, 0);
  const perJobMap = {};
  for (const r of perJob) (perJobMap[String(r._id.jobId)] ||= {})[r._id.stage] = r.count;

  res.json({
    totalApplications: total,
    totalJobs: jobs.length,
    currentByStage: Object.fromEntries(STAGES.map((s) => [s, cur[s] || 0])),
    funnel: STAGES.map((s) => ({ stage: s, reached: rea[s] || 0, conversionFromApplied: total ? Math.round(((rea[s] || 0) / total) * 100) : 0 })),
    jobs: jobs.map((j) => ({ id: j._id, title: j.title, status: j.status, byStage: Object.fromEntries(STAGES.map((s) => [s, perJobMap[String(j._id)]?.[s] || 0])) })),
  });
}));
module.exports = router;
