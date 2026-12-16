const mongoose = require('mongoose');
const env = require('./config/env');
const { createApp } = require('./app');

(async () => {
  const missing = ['mongoUri', 'jwtSecret'].filter((k) => !env[k]);
  if (missing.length) {
    console.error(`Missing required environment variables for: ${missing.join(', ')} (see .env.example)`); // eslint-disable-line no-console
    process.exit(1);
  }
  if (env.jwtSecret.length < 32) {
    console.error('JWT_SECRET must be at least 32 characters'); // eslint-disable-line no-console
    process.exit(1);
  }
  await mongoose.connect(env.mongoUri);
  await Promise.all(mongoose.modelNames().map(name => mongoose.model(name).init()));
  createApp().listen(env.port, () => console.log(`API listening on :${env.port}`)); // eslint-disable-line no-console
})();
