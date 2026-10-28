const dns = require("node:dns");

dns.setServers(["8.8.8.8", "1.1.1.1"]);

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
  await mongoose.syncIndexes(); // builds the documented compound/unique indexes
  createApp().listen(env.port, () => console.log(`API listening on :${env.port}`)); // eslint-disable-line no-console
})();
