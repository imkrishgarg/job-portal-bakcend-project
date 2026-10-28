const router = require('express').Router();
const bcrypt = require('bcryptjs');
const { body } = require('express-validator');
const User = require('../models/User');
const Company = require('../models/Company');
const CandidateProfile = require('../models/CandidateProfile');
const { signToken, authenticate } = require('../middleware/auth');
const { loginLimiter } = require('../middleware/rateLimit');
const validate = require('../middleware/validate');
const { ApiError } = require('../utils/ApiError');
const { asyncHandler } = require('../utils/helpers');
const { ROLES } = require('../utils/constants');

const publicUser = (u) => ({ id: u._id, name: u.name, email: u.email, role: u.role, companyId: u.companyId });

// Public registration is limited to candidate and recruiter. Admins are created via the seed script only.
router.post(
  '/register',
  [
    body('name').isString().trim().notEmpty().isLength({ max: 100 }),
    body('email').isString().trim().isEmail().withMessage('Valid email required'),
    body('password').isString().isLength({ min: 8, max: 72 }).withMessage('Password must be 8-72 characters'),
    body('role').isIn([ROLES.CANDIDATE, ROLES.RECRUITER]).withMessage('Role must be candidate or recruiter'),
    body('companyName').if(body('role').equals(ROLES.RECRUITER)).isString().trim().notEmpty().withMessage('companyName is required for recruiters'),
  ],
  validate,
  asyncHandler(async (req, res) => {
    const { name, email, password, role, companyName } = req.body;
    if (await User.exists({ email: email.toLowerCase() })) throw new ApiError(409, 'Email already registered');
    const passwordHash = await bcrypt.hash(password, 12);
    let companyId;
    if (role === ROLES.RECRUITER) companyId = (await Company.create({ name: companyName })).id;
    const user = await User.create({ name, email, passwordHash, role, companyId });
    if (role === ROLES.CANDIDATE) await CandidateProfile.create({ userId: user._id });
    res.status(201).json({ token: signToken(user), user: publicUser(user) });
  })
);

router.post(
  '/login',
  loginLimiter,
  [body('email').isString().trim().notEmpty(), body('password').isString().notEmpty()],
  validate,
  asyncHandler(async (req, res) => {
    const user = await User.findOne({ email: req.body.email.toLowerCase() }).select('+passwordHash');
    const ok = user && (await bcrypt.compare(req.body.password, user.passwordHash));
    if (!ok) throw new ApiError(401, 'Invalid email or password');
    if (!user.isActive) throw new ApiError(403, 'Account is disabled');
    res.json({ token: signToken(user), user: publicUser(user) });
  })
);

router.get('/me', authenticate, (req, res) => res.json({ user: publicUser(req.user) }));
module.exports = router;
