const os = require('os');
const path = require('path');
const crypto = require('crypto');

// Must be set before the app modules (and config/env) are required.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-123';
process.env.MONGODB_URI = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27018';
process.env.RATE_LIMIT_ENABLED = process.env.RATE_LIMIT_ENABLED || 'false';
process.env.UPLOAD_DIR = path.join(os.tmpdir(), `jp-uploads-${crypto.randomBytes(4).toString('hex')}`);
process.env.SIGNED_URL_TTL_SECONDS = '120';

const mongoose = require('mongoose');
const request = require('supertest');

const dbName = `jobportal_test_${crypto.randomBytes(4).toString('hex')}`;
const connect = async () => {
  await mongoose.connect(process.env.MONGODB_URI, { dbName });
  await mongoose.connection.dropDatabase();
  await mongoose.syncIndexes();
};
const disconnect = async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
};

const pdf = (extra = '') => Buffer.from(`%PDF-1.4\n1 0 obj<<>>endobj\n${extra}\n%%EOF`);
const docx = () => Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from('fake-docx-body')]);

module.exports = { mongoose, request, connect, disconnect, pdf, docx };
