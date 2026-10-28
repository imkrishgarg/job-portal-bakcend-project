const router = require('express').Router();
const { body } = require('express-validator');
const CandidateProfile = require('../models/CandidateProfile');
const { authenticate, requireRole } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { asyncHandler } = require('../utils/helpers');
const { completionScore } = require('../services/scoring');
const { ROLES } = require('../utils/constants');

router.use(authenticate, requireRole(ROLES.CANDIDATE));

const view = (p) => ({ ...p.toObject(), completion: completionScore(p) });

router.get('/me', asyncHandler(async (req, res) => {
  const profile = await CandidateProfile.findOneAndUpdate({ userId: req.user._id }, { $setOnInsert: { userId: req.user._id } }, { upsert: true, new: true });
  res.json({ profile: view(profile) });
}));

router.put(
  '/me',
  [
    body('headline').optional().isString().trim().isLength({ max: 200 }),
    body('skills').optional().isArray({ max: 50 }),
    body('skills.*').isString().trim().isLength({ min: 1, max: 50 }),
    body('experienceYears').optional().isFloat({ min: 0, max: 60 }),
    body('education').optional().isArray({ max: 10 }),
    body('education.*.degree').optional().isString().trim().isLength({ max: 100 }),
    body('education.*.institution').optional().isString().trim().isLength({ max: 150 }),
    body('education.*.year').optional().isInt({ min: 1950, max: 2100 }),
    body('expectedCtc').optional().isFloat({ min: 0 }),
    body('portfolioLinks').optional().isArray({ max: 10 }),
    body('portfolioLinks.*').isURL({ protocols: ['http', 'https'], require_protocol: true }).withMessage('Portfolio links must be http(s) URLs'),
  ],
  validate,
  asyncHandler(async (req, res) => {
    // Whitelist: resumes can only change through the upload endpoint; userId can never change.
    const allowed = ['headline', 'skills', 'experienceYears', 'education', 'expectedCtc', 'portfolioLinks'];
    const update = {};
    for (const k of allowed) if (req.body[k] !== undefined) update[k] = req.body[k];
    const profile = await CandidateProfile.findOneAndUpdate({ userId: req.user._id }, { $set: update }, { upsert: true, new: true, runValidators: true });
    res.json({ profile: view(profile) });
  })
);
module.exports = router;
