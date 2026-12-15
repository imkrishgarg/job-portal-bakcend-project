// Own process: rate limiting enabled, tiny AI quota.
process.env.RATE_LIMIT_ENABLED = 'true';
process.env.AI_RATE_LIMIT_PER_HOUR = '2';
process.env.OPENAI_MODEL = 'test-model';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { request, connect, disconnect } = require('./helpers');

let agent, token, other, jobId, resumeId;
before(async () => {
  await connect();
  agent = request(require('../src/app').createApp());
  require('../src/services/ai').__setClientForTests({ responses: { create: async () => ({ status: 'completed', output_text: JSON.stringify({ matchScore: 60, summary: 's', matchedSkills: [], missingSkills: [], suggestions: [] }) }) } });
  const reg = async (name, role, extra) => (await agent.post('/api/auth/register').send({ name, email: `${name}@t.dev`, password: 'Password123!', role, ...extra })).body.token;
  const rec = await reg('rec', 'recruiter', { companyName: 'Acme' });
  token = await reg('cand', 'candidate');
  other = await reg('cand2', 'candidate');
  const User = require('../src/models/User');
  const bcrypt = require('bcryptjs');
  await User.create({ name: 'a', email: 'a@t.dev', role: 'admin', passwordHash: await bcrypt.hash('Password123!', 4) });
  const admin = (await agent.post('/api/auth/login').send({ email: 'a@t.dev', password: 'Password123!' })).body.token;
  const job = (await agent.post('/api/jobs').set('Authorization', `Bearer ${rec}`).send({ title: 'Dev', description: 'd', skills: ['node'], location: 'Delhi', workMode: 'remote' })).body.job;
  await agent.patch(`/api/admin/jobs/${job._id}/approve`).set('Authorization', `Bearer ${admin}`);
  jobId = job._id;
  const up = (t) => agent.post('/api/uploads/resume').set('Authorization', `Bearer ${t}`).attach('resume', fs.readFileSync(path.join(__dirname, 'fixtures/resume.pdf')), { filename: 'cv.pdf', contentType: 'application/pdf' });
  resumeId = (await up(token)).body.resume._id;
  await up(other);
});
after(disconnect);

test('AI endpoint is limited per user (3rd call in an hour gets 429)', async () => {
  const call = (t) => agent.post('/api/ai/resume-match').set('Authorization', `Bearer ${t}`).send({ jobId, resumeId });
  assert.equal((await call(token)).status, 200);
  assert.equal((await call(token)).status, 200);
  assert.equal((await call(token)).status, 429);
});
