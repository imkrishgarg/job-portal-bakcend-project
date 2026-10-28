const rateLimit = require('express-rate-limit');
const env = require('../config/env');

const make = (max, windowMs, message) =>
  env.rateLimitEnabled
    ? rateLimit({ windowMs, max, standardHeaders: true, legacyHeaders: false, message: { error: message } })
    : (_req, _res, next) => next();

// Spec: rate limiting on login and apply endpoints.
const loginLimiter = make(10, 15 * 60 * 1000, 'Too many login attempts, try again later');
const applyLimiter = make(30, 15 * 60 * 1000, 'Too many applications submitted, try again later');
module.exports = { loginLimiter, applyLimiter };
