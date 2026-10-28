// Runs in its own process so the limiter is enabled for this file only.
process.env.RATE_LIMIT_ENABLED = 'true';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { request, connect, disconnect } = require('./helpers');

let agent;
before(async () => { await connect(); agent = request(require('../src/app').createApp()); });
after(disconnect);

test('login endpoint is rate limited (429 after 10 attempts)', async () => {
  const codes = [];
  for (let i = 0; i < 12; i++) codes.push((await agent.post('/api/auth/login').send({ email: 'a@b.co', password: 'x' })).status);
  assert.equal(codes.slice(0, 10).every((c) => c === 401), true, codes.join());
  assert.equal(codes[10], 429);
});
