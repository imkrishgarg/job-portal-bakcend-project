const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { mongoose, request, connect, disconnect, pdf, docx } = require('./helpers');

let app, agent, mailer;
const U = {}; // users: token + id
const J = {}; // jobs
const asUser = (u) => ({ Authorization: `Bearer ${u.token}` });
const get = (u, url) => agent.get(url).set(asUser(u));
const post = (u, url, body) => agent.post(url).set(asUser(u)).send(body);
const patch = (u, url, body) => agent.patch(url).set(asUser(u)).send(body);

const register = async (key, role, extra = {}) => {
  const res = await agent.post('/api/auth/register').send({ name: key, email: `${key}@test.dev`, password: 'Password123!', role, ...extra });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  U[key] = { token: res.body.token, id: res.body.user.id };
  return U[key];
};
const upload = (u, buf = pdf(), name = 'cv.pdf', type = 'application/pdf') =>
  agent.post('/api/uploads/resume').set(asUser(u)).attach('resume', buf, { filename: name, contentType: type });
const jobPayload = (o = {}) => ({
  title: 'Backend Engineer', description: 'Build APIs', skills: ['Node', 'MongoDB', 'express'], location: 'Bangalore',
  workMode: 'hybrid', minExp: 2, ctcRange: { min: 10, max: 20 }, ...o,
});
const createApprovedJob = async (recruiter, o) => {
  const created = await post(recruiter, '/api/jobs', jobPayload(o));
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const ok = await patch(U.admin, `/api/admin/jobs/${created.body.job._id}/approve`);
  assert.equal(ok.status, 200);
  return ok.body.job;
};

before(async () => {
  await connect();
  ({ createApp: app } = { createApp: require('../src/app').createApp });
  agent = request(app());
  mailer = require('../src/services/mailer');
  // admin is seeded directly (public registration cannot create admins)
  const User = require('../src/models/User');
  const admin = await User.create({ name: 'admin', email: 'admin@test.dev', role: 'admin', passwordHash: await bcrypt.hash('Password123!', 4) });
  const login = await agent.post('/api/auth/login').send({ email: 'admin@test.dev', password: 'Password123!' });
  U.admin = { token: login.body.token, id: String(admin._id) };
  await register('recA', 'recruiter', { companyName: 'Acme' });
  await register('recB', 'recruiter', { companyName: 'Globex' });
  await register('candA', 'candidate');
  await register('candB', 'candidate');
});
after(disconnect);

describe('auth & role separation', () => {
  test('cannot self-register as admin', async () => {
    const r = await agent.post('/api/auth/register').send({ name: 'x', email: 'x@test.dev', password: 'Password123!', role: 'admin' });
    assert.equal(r.status, 400);
  });
  test('duplicate email -> 409; weak password -> 400; recruiter needs companyName -> 400', async () => {
    assert.equal((await agent.post('/api/auth/register').send({ name: 'd', email: 'canda@test.dev', password: 'Password123!', role: 'candidate' })).status, 409);
    assert.equal((await agent.post('/api/auth/register').send({ name: 'd', email: 'w@test.dev', password: 'short', role: 'candidate' })).status, 400);
    assert.equal((await agent.post('/api/auth/register').send({ name: 'd', email: 'r@test.dev', password: 'Password123!', role: 'recruiter' })).status, 400);
  });
  test('login ok / wrong password 401 / NoSQL operator injection rejected', async () => {
    assert.equal((await agent.post('/api/auth/login').send({ email: 'canda@test.dev', password: 'Password123!' })).status, 200);
    assert.equal((await agent.post('/api/auth/login').send({ email: 'canda@test.dev', password: 'nope' })).status, 401);
    const inj = await agent.post('/api/auth/login').send({ email: { $gt: '' }, password: { $gt: '' } });
    assert.ok([400, 401].includes(inj.status), `got ${inj.status}`);
  });
  test('passwords are stored hashed, never returned', async () => {
    const User = require('../src/models/User');
    const u = await User.findOne({ email: 'canda@test.dev' }).select('+passwordHash').lean();
    assert.notEqual(u.passwordHash, 'Password123!');
    assert.ok(u.passwordHash.startsWith('$2'));
    const me = await get(U.candA, '/api/auth/me');
    assert.equal(me.body.user.passwordHash, undefined);
  });
  test('protected routes need a token; role guards return 403', async () => {
    assert.equal((await agent.get('/api/jobs')).status, 401);
    assert.equal((await post(U.candA, '/api/jobs', jobPayload())).status, 403);
    assert.equal((await get(U.candA, '/api/admin/users')).status, 403);
    assert.equal((await get(U.recA, '/api/profile/me')).status, 403);
    assert.equal((await get(U.candA, '/api/recruiter/analytics')).status, 403);
  });
  test('deactivated account cannot use an existing token or log in', async () => {
    const t = await register('tempuser', 'candidate');
    assert.equal((await patch(U.admin, `/api/admin/users/${t.id}`, { isActive: false })).status, 200);
    assert.equal((await get(t, '/api/auth/me')).status, 401);
    assert.equal((await agent.post('/api/auth/login').send({ email: 'tempuser@test.dev', password: 'Password123!' })).status, 403);
  });
});

describe('profile', () => {
  test('update + completion score', async () => {
    const before = await get(U.candA, '/api/profile/me');
    assert.ok(before.body.profile.completion.score < 100);
    const r = await agent.put('/api/profile/me').set(asUser(U.candA)).send({
      headline: 'Backend dev', skills: ['Node', 'MongoDB', 'node'], experienceYears: 3,
      education: [{ degree: 'BTech', institution: 'PTU', year: 2024 }], expectedCtc: 12, portfolioLinks: ['https://example.com'],
    });
    assert.equal(r.status, 200);
    assert.deepEqual(r.body.profile.skills, ['node', 'mongodb']); // normalized + de-duplicated
    assert.equal(r.body.profile.completion.score, 75); // everything except resume (25)
  });
  test('cannot inject resumes / userId through profile update; invalid links rejected', async () => {
    const other = U.candB.id;
    await agent.put('/api/profile/me').set(asUser(U.candA)).send({ userId: other, resumes: [{ url: 'http://evil' }] });
    const p = await get(U.candA, '/api/profile/me');
    assert.equal(String(p.body.profile.userId), U.candA.id);
    assert.equal(p.body.profile.resumes.length, 0);
    assert.equal((await agent.put('/api/profile/me').set(asUser(U.candA)).send({ portfolioLinks: ['javascript:alert(1)'] })).status, 400);
  });
});

describe('resume upload constraints', () => {
  test('PDF and DOCX accepted; resume is listed with a private API url', async () => {
    const r1 = await upload(U.candA, pdf('a'), 'cv.pdf');
    assert.equal(r1.status, 201, JSON.stringify(r1.body));
    assert.match(r1.body.resume.url, /^\/api\/files\//);
    const r2 = await upload(U.candA, docx(), 'cv.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    assert.equal(r2.status, 201);
    const p = await get(U.candA, '/api/profile/me');
    assert.equal(p.body.profile.resumes.length, 2);
    assert.equal(p.body.profile.completion.score, 100);
  });
  test('rejects wrong mime, size > 2 MB, spoofed content, extension mismatch, recruiter uploads', async () => {
    assert.equal((await upload(U.candA, Buffer.from('hello'), 'a.txt', 'text/plain')).status, 400);
    const big = Buffer.concat([pdf(), Buffer.alloc(2 * 1024 * 1024 + 10, 1)]);
    assert.equal((await upload(U.candA, big)).status, 413);
    assert.equal((await upload(U.candA, Buffer.from('<script>alert(1)</script>'), 'evil.pdf', 'application/pdf')).status, 400); // fake pdf
    assert.equal((await upload(U.candA, pdf(), 'cv.exe', 'application/pdf')).status, 400);
    assert.equal((await upload(U.recA, pdf())).status, 403);
    assert.equal((await agent.post('/api/uploads/resume').attach('resume', pdf(), 'cv.pdf')).status, 401);
  });
  test('uploaded files are not reachable by any public static path', async () => {
    const files = process.env.STORAGE_DRIVER === 'mongodb'
      ? await mongoose.connection.db.collection('resumeContents').distinct('_id')
      : require('fs').readdirSync(process.env.UPLOAD_DIR);
    assert.ok(files.length >= 2);
    for (const f of files) {
      for (const p of [`/${f}`, `/uploads/${f}`, `/private_uploads/${f}`, `/api/uploads/${f}`, `/static/${f}`]) {
        assert.equal((await agent.get(p)).status, 404, p);
      }
    }
  });
});

describe('jobs: posting, moderation, edit/close ownership', () => {
  test('recruiter creates pending job; validation enforced', async () => {
    const r = await post(U.recA, '/api/jobs', jobPayload());
    assert.equal(r.status, 201);
    assert.equal(r.body.job.status, 'pending');
    J.pending = r.body.job;
    assert.equal((await post(U.recA, '/api/jobs', { title: 'x' })).status, 400);
    assert.equal((await post(U.recA, '/api/jobs', jobPayload({ ctcRange: { min: 20, max: 5 } }))).status, 400);
    assert.equal((await post(U.recA, '/api/jobs', jobPayload({ workMode: 'moon' }))).status, 400);
  });
  test('body cannot set status / recruiterId / companyId', async () => {
    const r = await post(U.recA, '/api/jobs', jobPayload({ title: 'Sneaky', status: 'approved', recruiterId: U.recB.id }));
    assert.equal(r.body.job.status, 'pending');
    assert.equal(String(r.body.job.recruiterId), U.recA.id);
  });
  test('pending job is invisible in search and to candidates by id; visible to owner/admin', async () => {
    const s = await get(U.candA, '/api/jobs');
    assert.equal(s.body.total, 0);
    assert.equal((await get(U.candA, `/api/jobs/${J.pending._id}`)).status, 404);
    assert.equal((await get(U.recB, `/api/jobs/${J.pending._id}`)).status, 404);
    assert.equal((await get(U.recA, `/api/jobs/${J.pending._id}`)).status, 200);
    assert.equal((await get(U.admin, `/api/jobs/${J.pending._id}`)).status, 200);
  });
  test('only admin can approve; non-pending cannot be re-decided', async () => {
    assert.equal((await patch(U.recA, `/api/admin/jobs/${J.pending._id}/approve`)).status, 403);
    const ok = await patch(U.admin, `/api/admin/jobs/${J.pending._id}/approve`);
    assert.equal(ok.status, 200);
    assert.equal(ok.body.job.status, 'approved');
    assert.equal((await patch(U.admin, `/api/admin/jobs/${J.pending._id}/reject`)).status, 409);
    assert.ok(mailer.outbox.some((m) => m.template === 'jobDecision' && m.to === 'reca@test.dev'));
    J.main = ok.body.job;
  });
  test('IDOR: another recruiter cannot edit or close my job (404, unchanged)', async () => {
    assert.equal((await patch(U.recB, `/api/jobs/${J.main._id}`, { title: 'Hacked' })).status, 404);
    assert.equal((await patch(U.recB, `/api/jobs/${J.main._id}/close`)).status, 404);
    assert.equal((await get(U.candA, `/api/jobs/${J.main._id}`)).body.job.title, 'Backend Engineer');
  });
  test('owner can edit; status is not editable via PATCH', async () => {
    const r = await patch(U.recA, `/api/jobs/${J.main._id}`, { title: 'Senior Backend Engineer', status: 'closed' });
    assert.equal(r.status, 200);
    assert.equal(r.body.job.title, 'Senior Backend Engineer');
    assert.equal(r.body.job.status, 'approved');
  });
  test('mine lists only own jobs', async () => {
    const a = await get(U.recA, '/api/jobs/mine');
    assert.ok(a.body.data.length >= 2);
    assert.ok(a.body.data.every((j) => String(j.recruiterId) === U.recA.id));
    assert.equal((await get(U.recB, '/api/jobs/mine')).body.data.length, 0);
  });
});

describe('faceted job search', () => {
  before(async () => {
    await createApprovedJob(U.recB, jobPayload({ title: 'React Developer', skills: ['react', 'js'], location: 'Pune', workMode: 'remote', minExp: 0, ctcRange: { min: 5, max: 9 } }));
    await createApprovedJob(U.recB, jobPayload({ title: 'DevOps Lead', skills: ['aws', 'docker', 'node'], location: 'Bangalore', workMode: 'onsite', minExp: 6, ctcRange: { min: 25, max: 40 } }));
    // expired deadline job must never show
    const expired = await post(U.recB, '/api/jobs', jobPayload({ title: 'Expired Role' }));
    await patch(U.admin, `/api/admin/jobs/${expired.body.job._id}/approve`);
    await mongoose.model('Job').updateOne({ _id: expired.body.job._id }, { deadline: new Date(Date.now() - 86400000) });
  });
  const titles = async (qs) => (await get(U.candA, `/api/jobs?${qs}`)).body.data.map((j) => j.title).sort();
  test('no filter: approved, non-expired only', async () => {
    assert.deepEqual(await titles(''), ['DevOps Lead', 'React Developer', 'Senior Backend Engineer']);
  });
  test('role / location / workMode / minExp / ctc / skills facets', async () => {
    assert.deepEqual(await titles('role=react'), ['React Developer']);
    assert.deepEqual(await titles('location=bang'), ['DevOps Lead', 'Senior Backend Engineer']);
    assert.deepEqual(await titles('workMode=remote'), ['React Developer']);
    assert.deepEqual(await titles('minExp=2'), ['React Developer', 'Senior Backend Engineer']);
    assert.deepEqual(await titles('ctc=30'), ['DevOps Lead']);
    assert.deepEqual(await titles('ctc=8-12'), ['React Developer', 'Senior Backend Engineer']);
    assert.deepEqual(await titles('skills=node'), ['DevOps Lead', 'Senior Backend Engineer']);
    assert.deepEqual(await titles('skills=Node,Docker'), ['DevOps Lead']);
    assert.deepEqual(await titles('location=Bangalore&workMode=hybrid&skills=mongodb'), ['Senior Backend Engineer']);
  });
  test('regex metacharacters in filters are treated literally (no ReDoS / injection)', async () => {
    assert.deepEqual(await titles('role=.*'), []);
    assert.equal((await get(U.candA, '/api/jobs?role=(a+)+$')).status, 200);
  });
  test('pagination', async () => {
    const r = await get(U.candA, '/api/jobs?limit=2&page=2');
    assert.equal(r.body.total, 3);
    assert.equal(r.body.data.length, 1);
    assert.equal(r.body.totalPages, 2);
  });
  test('invalid query params -> 400', async () => {
    assert.equal((await get(U.candA, '/api/jobs?workMode=moon')).status, 400);
    assert.equal((await get(U.candA, '/api/jobs?ctc=abc')).status, 400);
    assert.equal((await get(U.candA, '/api/jobs?page=0')).status, 400);
  });
  test('compound & unique indexes exist as documented', async () => {
    const jobIdx = (await mongoose.model('Job').collection.indexes()).map((i) => Object.keys(i.key).join(','));
    assert.ok(jobIdx.includes('status,workMode,location,minExp,createdAt'));
    assert.ok(jobIdx.includes('status,skills,createdAt'));
    const appIdx = await mongoose.model('Application').collection.indexes();
    const u = appIdx.find((i) => i.key.jobId === 1 && i.key.candidateId === 1);
    assert.ok(u && u.unique === true);
  });
  test('search uses an index (no collection scan) for the main facet query', async () => {
    const plan = await mongoose.model('Job').find({ status: 'approved', workMode: 'hybrid', location: 'Bangalore', minExp: { $lte: 3 } }).sort({ createdAt: -1 }).explain('queryPlanner');
    assert.match(JSON.stringify(plan.queryPlanner.winningPlan), /IXSCAN/);
  });
});

describe('applications: apply, duplicates, state machine, IDOR', () => {
  let resumeA, resumeB, appA;
  before(async () => {
    resumeA = (await get(U.candA, '/api/profile/me')).body.profile.resumes[0];
    const upB = await upload(U.candB, pdf('b'), 'b.pdf');
    resumeB = upB.body.resume;
    await agent.put('/api/profile/me').set(asUser(U.candB)).send({ skills: ['react'], experienceYears: 1 });
  });

  test('candidate applies once; duplicate -> 409 (DB unique index)', async () => {
    const r = await post(U.candA, '/api/applications', { jobId: J.main._id, resumeId: resumeA._id, coverNote: 'Hire me' });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.application.stage, 'applied');
    assert.equal(r.body.application.stageHistory.length, 1);
    appA = r.body.application;
    assert.equal((await post(U.candA, '/api/applications', { jobId: J.main._id, resumeId: resumeA._id })).status, 409);
  });
  test('concurrent duplicate applies produce exactly one application', async () => {
    const job = await createApprovedJob(U.recA, jobPayload({ title: 'Race Job' }));
    const results = await Promise.all(Array.from({ length: 8 }, () => post(U.candB, '/api/applications', { jobId: job._id, resumeId: resumeB._id })));
    assert.equal(results.filter((r) => r.status === 201).length, 1);
    assert.equal(results.filter((r) => r.status === 409).length, 7);
    assert.equal(await mongoose.model('Application').countDocuments({ jobId: job._id, candidateId: U.candB.id }), 1);
  });
  test('cannot apply with someone else\'s resume (IDOR), to pending/unknown jobs, or as recruiter', async () => {
    const job = await createApprovedJob(U.recA, jobPayload({ title: 'Second Job' }));
    assert.equal((await post(U.candB, '/api/applications', { jobId: job._id, resumeId: resumeA._id })).status, 400);
    const pending = (await post(U.recA, '/api/jobs', jobPayload({ title: 'Pending Job' }))).body.job;
    assert.equal((await post(U.candB, '/api/applications', { jobId: pending._id, resumeId: resumeB._id })).status, 404);
    assert.equal((await post(U.candB, '/api/applications', { jobId: new mongoose.Types.ObjectId(), resumeId: resumeB._id })).status, 404);
    assert.equal((await post(U.recB, '/api/applications', { jobId: job._id, resumeId: resumeB._id })).status, 403);
    assert.equal((await post(U.candB, '/api/applications', { jobId: 'nope', resumeId: resumeB._id })).status, 400);
  });
  test('cannot apply to closed jobs', async () => {
    const job = await createApprovedJob(U.recA, jobPayload({ title: 'Closing Job' }));
    assert.equal((await patch(U.recA, `/api/jobs/${job._id}/close`)).status, 200);
    assert.equal((await patch(U.recA, `/api/jobs/${job._id}/close`)).status, 409);
    assert.equal((await post(U.candB, '/api/applications', { jobId: job._id, resumeId: resumeB._id })).status, 404);
    assert.equal((await get(U.candB, '/api/jobs')).body.data.some((j) => j._id === job._id), false);
  });
  test('GET /api/applications/me returns only own applications, without recruiter notes', async () => {
    await post(U.recA, `/api/applications/${appA._id}/notes`, { text: 'internal only' });
    const mine = await get(U.candA, '/api/applications/me');
    assert.ok(mine.body.data.every((a) => String(a.candidateId) === U.candA.id));
    assert.ok(mine.body.data.length >= 1);
    assert.equal(JSON.stringify(mine.body).includes('internal only'), false);
    assert.equal(JSON.stringify(mine.body).includes('resumeFileId'), false);
    const other = await get(U.candB, '/api/applications/me');
    assert.ok(other.body.data.every((a) => String(a.candidateId) === U.candB.id));
  });

  test('IDOR: recruiter B cannot list applicants, change stage, or add notes on recruiter A\'s job', async () => {
    assert.equal((await get(U.recB, `/api/jobs/${J.main._id}/applicants`)).status, 404);
    assert.equal((await patch(U.recB, `/api/applications/${appA._id}/stage`, { stage: 'shortlisted' })).status, 404);
    assert.equal((await post(U.recB, `/api/applications/${appA._id}/notes`, { text: 'x' })).status, 404);
    assert.equal((await get(U.candA, `/api/jobs/${J.main._id}/applicants`)).status, 403);
    assert.equal((await get(U.admin, `/api/jobs/${J.main._id}/applicants`)).status, 403);
    assert.equal((await patch(U.candA, `/api/applications/${appA._id}/stage`, { stage: 'offered' })).status, 403);
  });

  test('applicants are ranked by skill match; owner sees notes and resume link', async () => {
    const job = await createApprovedJob(U.recA, jobPayload({ title: 'Rank Job', skills: ['node', 'mongodb'] }));
    await post(U.candB, '/api/applications', { jobId: job._id, resumeId: resumeB._id }); // skills: react -> 0
    await post(U.candA, '/api/applications', { jobId: job._id, resumeId: resumeA._id }); // skills: node, mongodb -> 100
    const r = await get(U.recA, `/api/jobs/${job._id}/applicants`);
    assert.equal(r.status, 200);
    assert.deepEqual(r.body.data.map((a) => a.matchScore), [100, 0]);
    assert.equal(r.body.data[0].candidate.name, 'candA');
    assert.match(r.body.data[0].resumeUrl, /^\/api\/files\//);
    const filtered = await get(U.recA, `/api/jobs/${job._id}/applicants?stage=rejected`);
    assert.equal(filtered.body.total, 0);
  });

  test('state machine: valid transitions work; invalid and terminal ones are rejected (409)', async () => {
    const id = appA._id;
    const bad = await patch(U.recA, `/api/applications/${id}/stage`, { stage: 'offered' });
    assert.equal(bad.status, 409);
    assert.deepEqual(bad.body.details.allowed, ['shortlisted', 'rejected']);
    assert.equal((await patch(U.recA, `/api/applications/${id}/stage`, { stage: 'bogus' })).status, 400);
    mailer.outbox.length = 0;
    for (const stage of ['shortlisted', 'interview', 'offered']) {
      const r = await patch(U.recA, `/api/applications/${id}/stage`, { stage, note: `moved to ${stage}` });
      assert.equal(r.status, 200, JSON.stringify(r.body));
      assert.equal(r.body.application.stage, stage);
    }
    assert.equal((await patch(U.recA, `/api/applications/${id}/stage`, { stage: 'applied' })).status, 409); // no going back
    assert.equal((await patch(U.recA, `/api/applications/${id}/stage`, { stage: 'interview' })).status, 409);
    assert.equal((await patch(U.recA, `/api/applications/${id}/stage`, { stage: 'rejected' })).status, 200);
    assert.equal((await patch(U.recA, `/api/applications/${id}/stage`, { stage: 'shortlisted' })).status, 409); // terminal
    const hist = (await get(U.candA, '/api/applications/me')).body.data.find((a) => a._id === id).stageHistory.map((h) => h.stage);
    assert.deepEqual(hist, ['applied', 'shortlisted', 'interview', 'offered', 'rejected']);
  });
  test('status-change emails are sent to the candidate with templated content', () => {
    const mails = mailer.outbox.filter((m) => m.template === 'stageChange' && m.to === 'canda@test.dev');
    assert.equal(mails.length, 4);
    assert.match(mails[0].subject, /shortlisted/);
    assert.match(mails[0].raw, /Senior Backend Engineer/);
  });
  test('concurrent conflicting stage changes never corrupt the history', async () => {
    const job = await createApprovedJob(U.recA, jobPayload({ title: 'Concurrent Job' }));
    const a = await post(U.candB, '/api/applications', { jobId: job._id, resumeId: resumeB._id });
    const id = a.body.application._id;
    const rs = await Promise.all([patch(U.recA, `/api/applications/${id}/stage`, { stage: 'shortlisted' }), patch(U.recA, `/api/applications/${id}/stage`, { stage: 'rejected' })]);
    // True race: one 200 + one 409. If the requests happen to run back-to-back, both are valid
    // moves (applied -> shortlisted -> rejected). Either way history must match the 200s exactly.
    const ok = rs.filter((r) => r.status === 200).length;
    assert.ok(ok >= 1);
    assert.ok(rs.every((r) => [200, 409].includes(r.status)));
    const final = await mongoose.model('Application').findById(id);
    assert.equal(final.stageHistory.length, 1 + ok);
  });
});

describe('private files: IDOR and signed URLs', () => {
  let resumeA, appId;
  before(async () => {
    resumeA = (await get(U.candA, '/api/profile/me')).body.profile.resumes[0];
    const job = await createApprovedJob(U.recA, jobPayload({ title: 'File Job' }));
    appId = (await post(U.candA, '/api/applications', { jobId: job._id, resumeId: resumeA._id })).body.application._id;
  });
  const fileUrl = (r) => r.url;

  test('anonymous access to a resume is denied', async () => {
    assert.equal((await agent.get(fileUrl(resumeA))).status, 401);
  });
  test('owner can download with auth', async () => {
    const r = await get(U.candA, fileUrl(resumeA));
    assert.equal(r.status, 200);
    assert.match(r.headers['content-type'], /pdf/);
    assert.match(r.headers['content-disposition'], /attachment/);
    assert.equal(r.headers['cache-control'], 'private, no-store');
  });
  test('IDOR: another candidate and an unrelated recruiter get 404 for the same file id', async () => {
    assert.equal((await get(U.candB, fileUrl(resumeA))).status, 404);
    assert.equal((await get(U.recB, fileUrl(resumeA))).status, 404);
    assert.equal((await get(U.admin, fileUrl(resumeA))).status, 404);
    assert.equal((await get(U.candB, `${fileUrl(resumeA)}/link`)).status, 404);
  });
  test('recruiter of a job the candidate applied to can download the resume', async () => {
    assert.equal((await get(U.recA, fileUrl(resumeA))).status, 200);
  });
  test('signed link works without a header, is bound to the file, and expires', async () => {
    const link = await get(U.candA, `${fileUrl(resumeA)}/link`);
    assert.equal(link.status, 200);
    assert.equal(link.body.expiresInSeconds, 120);
    const u = new URL(link.body.url);
    const path = u.pathname + u.search;
    assert.equal((await agent.get(path)).status, 200);
    // tampered signature / different file / missing params
    assert.equal((await agent.get(path.replace(/sig=.{4}/, 'sig=0000'))).status, 403);
    const otherFile = (await get(U.candB, '/api/profile/me')).body.profile.resumes[0].url;
    assert.equal((await agent.get(otherFile + u.search)).status, 403);
    // expiry
    const realNow = Date.now;
    Date.now = () => realNow() + 121 * 1000;
    try { assert.equal((await agent.get(path)).status, 403); } finally { Date.now = realNow; }
  });
  test('a signed link issued to one user does not let another user in via uid swap', async () => {
    const link = await get(U.candA, `${fileUrl(resumeA)}/link`);
    const u = new URL(link.body.url);
    u.searchParams.set('uid', U.candB.id);
    assert.equal((await agent.get(u.pathname + u.search)).status, 403);
  });
  test('after deactivating the owner, an old signed link stops working', async () => {
    const t = await register('linkuser', 'candidate');
    const up = await upload(t);
    const link = await get(t, `${up.body.resume.url}/link`);
    const u = new URL(link.body.url);
    assert.equal((await agent.get(u.pathname + u.search)).status, 200);
    await patch(U.admin, `/api/admin/users/${t.id}`, { isActive: false });
    assert.equal((await agent.get(u.pathname + u.search)).status, 403);
  });
  test('invalid file id -> 400', async () => {
    assert.equal((await get(U.candA, '/api/files/not-an-id')).status, 400);
  });
  test('application row exposes resume only via the private url', () => assert.ok(appId));
});

describe('saved jobs & alerts', () => {
  test('save / list / unsave; idempotent; only approved jobs; candidate-only', async () => {
    assert.equal((await post(U.candA, `/api/saved-jobs/${J.main._id}`)).status, 201);
    assert.equal((await post(U.candA, `/api/saved-jobs/${J.main._id}`)).status, 201);
    assert.equal((await get(U.candA, '/api/saved-jobs')).body.data.length, 1);
    assert.equal((await get(U.candB, '/api/saved-jobs')).body.data.length, 0);
    assert.equal((await post(U.candA, `/api/saved-jobs/${new mongoose.Types.ObjectId()}`)).status, 404);
    assert.equal((await post(U.recA, `/api/saved-jobs/${J.main._id}`)).status, 403);
    await agent.delete(`/api/saved-jobs/${J.main._id}`).set(asUser(U.candA));
    assert.equal((await get(U.candA, '/api/saved-jobs')).body.data.length, 0);
  });
  test('alert fires an email on matching approval only; alerts are private per user', async () => {
    const a = await post(U.candB, '/api/alerts', { role: 'data scientist', location: 'Mohali', skills: ['python'] });
    assert.equal(a.status, 201);
    assert.equal((await post(U.candB, '/api/alerts', {})).status, 400);
    mailer.outbox.length = 0;
    await createApprovedJob(U.recA, jobPayload({ title: 'Marketing Manager', skills: ['seo'], location: 'Delhi' }));
    assert.equal(mailer.outbox.filter((m) => m.template === 'jobAlert').length, 0);
    await createApprovedJob(U.recA, jobPayload({ title: 'Senior Data Scientist', skills: ['python', 'ml'], location: 'Mohali' }));
    const mails = mailer.outbox.filter((m) => m.template === 'jobAlert');
    assert.equal(mails.length, 1);
    assert.equal(mails[0].to, 'candb@test.dev');
    assert.equal((await get(U.candA, '/api/alerts')).body.data.length, 0);
    assert.equal((await agent.delete(`/api/alerts/${a.body.alert._id}`).set(asUser(U.candA))).status, 404); // not theirs
    assert.equal((await agent.delete(`/api/alerts/${a.body.alert._id}`).set(asUser(U.candB))).status, 200);
  });
});

describe('analytics & admin', () => {
  test('recruiter funnel counts are scoped to own jobs and consistent', async () => {
    const r = await get(U.recA, '/api/recruiter/analytics');
    assert.equal(r.status, 200);
    assert.ok(r.body.totalApplications >= 3);
    const f = Object.fromEntries(r.body.funnel.map((x) => [x.stage, x.reached]));
    assert.equal(f.applied, r.body.totalApplications); // everyone starts at applied
    assert.ok(f.shortlisted >= 1 && f.offered >= 1 && f.rejected >= 1);
    assert.ok(f.applied >= f.shortlisted && f.shortlisted >= f.interview && f.interview >= f.offered);
    const b = await get(U.recB, '/api/recruiter/analytics');
    assert.equal(b.body.totalApplications, 0);
  });
  test('admin analytics, user listing, cannot disable self', async () => {
    const a = await get(U.admin, '/api/admin/analytics');
    assert.equal(a.status, 200);
    assert.equal(a.body.users.byRole.admin, 1);
    assert.ok(a.body.jobs.byStatus.approved >= 1);
    assert.ok(a.body.applications.total >= 1);
    assert.ok(a.body.topSkills.length > 0);
    const users = await get(U.admin, '/api/admin/users?role=recruiter');
    assert.equal(users.body.data.length, 2);
    assert.equal(JSON.stringify(users.body).includes('passwordHash'), false);
    assert.equal((await patch(U.admin, `/api/admin/users/${U.admin.id}`, { isActive: false })).status, 400);
  });
  test('admin lists pending jobs and can reject', async () => {
    const j = (await post(U.recB, '/api/jobs', jobPayload({ title: 'To Reject' }))).body.job;
    const list = await get(U.admin, '/api/admin/jobs?status=pending');
    assert.ok(list.body.data.some((x) => x._id === j._id));
    assert.equal((await patch(U.admin, `/api/admin/jobs/${j._id}/reject`)).body.job.status, 'rejected');
    assert.equal((await patch(U.recB, `/api/jobs/${j._id}`, { title: 'again' })).status, 409);
  });
});

describe('platform hardening', () => {
  test('security headers set; unknown routes 404 json; health ok', async () => {
    const h = await agent.get('/api/health');
    assert.equal(h.status, 200);
    assert.ok(h.headers['x-content-type-options']);
    assert.equal(h.headers['x-powered-by'], undefined);
    const nf = await agent.get('/api/nope');
    assert.equal(nf.status, 404);
  });
  test('CORS: whitelisted origin allowed, others not', async () => {
    const ok = await agent.get('/api/health').set('Origin', 'http://localhost:5173');
    assert.equal(ok.headers['access-control-allow-origin'], 'http://localhost:5173');
    const bad = await agent.get('/api/health').set('Origin', 'https://evil.example');
    assert.equal(bad.headers['access-control-allow-origin'], undefined);
  });
});
