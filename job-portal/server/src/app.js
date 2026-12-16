const express = require('express');
const path = require('node:path');
const helmet = require('helmet');
const cors = require('cors');
const mongoSanitize = require('express-mongo-sanitize');
const env = require('./config/env');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

const createApp = () => {
  const app = express();
  app.set('trust proxy', 1); // Render sits behind a proxy; needed for correct client IPs in rate limiting
  app.use(helmet());
  app.use(
    cors({
      origin: (origin, cb) => (!origin || env.clientOrigins.includes(origin) ? cb(null, true) : cb(null, false)), // whitelist
      credentials: true,
    })
  );
  app.use(express.json({ limit: '100kb' }));
  app.use(mongoSanitize()); // strips $ and . operators from body/query/params (NoSQL injection)

  app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
  app.use('/api/auth', require('./routes/auth'));
  app.use('/api/profile', require('./routes/profile'));
  app.use('/api/jobs', require('./routes/jobs'));
  app.use('/api/applications', require('./routes/applications'));
  app.use('/api', require('./routes/uploads')); // /api/uploads/resume, /api/files/:id
  app.use('/api', require('./routes/saved')); // /api/saved-jobs, /api/alerts
  app.use('/api/ai', require('./routes/ai'));
  app.use('/api/recruiter', require('./routes/recruiter'));
  app.use('/api/admin', require('./routes/admin'));

  if (env.serveClient) {
    const dist = path.resolve(__dirname, '../../client/dist');
    app.use('/api', notFoundHandler);
    app.use(express.static(dist));
    app.get(['/', '/login', '/register', '/jobs', '/jobs/:id', '/candidate/*', '/recruiter', '/recruiter/*', '/admin'], (_req, res) => {
      res.sendFile(path.join(dist, 'index.html'));
    });
  }
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
};
module.exports = { createApp };
