const dns = require('node:dns');
dns.setServers(['8.8.8.8', '1.1.1.1']); // same DNS workaround as server.js (Atlas mongodb+srv lookups)

// Seeds demo data for staging / local review. Refuses to run against production unless forced.
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const mongoose = require('mongoose');
const env = require('../config/env');
const User = require('../models/User');
const Company = require('../models/Company');
const CandidateProfile = require('../models/CandidateProfile');
const Job = require('../models/Job');
const Application = require('../models/Application');
const FileAsset = require('../models/FileAsset');
const SavedJob = require('../models/SavedJob');
const storage = require('../services/storage');

const PASSWORD = process.env.DEMO_PASSWORD || 'Demo@12345';
const DEMO = {
  admin: { name: 'Demo Admin', email: 'admin@demo.com' },
  recruiter: { name: 'Riya Recruiter', email: 'recruiter@demo.com' },
  recruiter2: { name: 'Rohan Recruiter', email: 'recruiter2@demo.com' },
  candidate: { name: 'Chirag Candidate', email: 'candidate@demo.com' },
};
const EXTRA_CANDIDATES = [
  { name: 'Asha Verma', email: 'asha@demo.com', skills: ['node', 'express', 'mongodb', 'react'], exp: 3, headline: 'Full-stack developer' },
  { name: 'Kabir Singh', email: 'kabir@demo.com', skills: ['react', 'typescript'], exp: 1, headline: 'Frontend developer' },
  { name: 'Meera Nair', email: 'meera@demo.com', skills: ['node', 'aws', 'docker'], exp: 5, headline: 'Backend / DevOps engineer' },
  { name: 'Dev Patel', email: 'dev@demo.com', skills: ['python', 'ml'], exp: 2, headline: 'Data enthusiast' },
];

const samplePdf = (name) => Buffer.from(`%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\n% Demo resume for ${name}\n%%EOF`);

const makeResume = async (userId, name) => {
  const key = `${crypto.randomBytes(24).toString('hex')}.pdf`;
  const buf = samplePdf(name);
  await storage.put(key, buf, 'application/pdf');
  const file = await FileAsset.create({ ownerId: userId, key, name: `${name.replace(/\s+/g, '_')}_resume.pdf`, mime: 'application/pdf', size: buf.length });
  return { fileId: file._id, url: `/api/files/${file._id}`, name: file.name };
};

const main = async () => {
  if (env.nodeEnv === 'production' && !process.argv.includes('--force')) {
    console.error('Refusing to seed with NODE_ENV=production. Re-run with --force only for a demo/staging database.');
    process.exit(1);
  }
  await mongoose.connect(env.mongoUri);
  await mongoose.syncIndexes();
  const reset = process.argv.includes('--reset');
  if (reset) {
    await Promise.all([User, Company, CandidateProfile, Job, Application, FileAsset, SavedJob].map((m) => m.deleteMany({})));
    console.log('Existing data cleared (--reset).');
  } else if (await User.exists({ email: DEMO.admin.email })) {
    console.log('Demo data already present. Use --reset to rebuild.');
    return mongoose.disconnect();
  }

  const passwordHash = await bcrypt.hash(PASSWORD, 12);
  const [acme, globex] = await Company.create([{ name: 'Acme Technologies' }, { name: 'Globex Systems' }]);
  const mk = (o) => User.create({ passwordHash, ...o });
  const admin = await mk({ ...DEMO.admin, role: 'admin' });
  const rec1 = await mk({ ...DEMO.recruiter, role: 'recruiter', companyId: acme._id });
  const rec2 = await mk({ ...DEMO.recruiter2, role: 'recruiter', companyId: globex._id });
  const cand = await mk({ ...DEMO.candidate, role: 'candidate' });

  const profile = { headline: 'Aspiring backend engineer', skills: ['node', 'express', 'mongodb'], experienceYears: 2, education: [{ degree: 'B.Tech CSE', institution: 'PTU', year: 2024 }], expectedCtc: 12, portfolioLinks: ['https://github.com/demo'] };
  await CandidateProfile.create({ userId: cand._id, ...profile, resumes: [await makeResume(cand._id, cand.name)] });

  const extra = [];
  for (const c of EXTRA_CANDIDATES) {
    const u = await mk({ name: c.name, email: c.email, role: 'candidate' });
    await CandidateProfile.create({ userId: u._id, headline: c.headline, skills: c.skills, experienceYears: c.exp, expectedCtc: 10 + c.exp * 2, education: [{ degree: 'B.Tech', institution: 'Demo University', year: 2022 }], resumes: [await makeResume(u._id, c.name)] });
    extra.push(u);
  }

  const J = (recruiter, company, o) => ({ recruiterId: recruiter._id, companyId: company._id, ...o });
  const jobs = await Job.create([
    J(rec1, acme, { title: 'Backend Engineer (Node.js)', description: 'Build and scale REST APIs with Node.js, Express and MongoDB.', skills: ['node', 'express', 'mongodb'], location: 'Bengaluru', workMode: 'hybrid', minExp: 1, ctcRange: { min: 10, max: 18 }, status: 'approved' }),
    J(rec1, acme, { title: 'Full Stack Developer (MERN)', description: 'Own features end-to-end across React and Node.', skills: ['react', 'node', 'mongodb'], location: 'Chandigarh', workMode: 'remote', minExp: 2, ctcRange: { min: 12, max: 22 }, status: 'approved' }),
    J(rec1, acme, { title: 'DevOps Engineer', description: 'CI/CD, containers and cloud infrastructure.', skills: ['aws', 'docker', 'node'], location: 'Pune', workMode: 'onsite', minExp: 4, ctcRange: { min: 18, max: 30 }, status: 'approved' }),
    J(rec1, acme, { title: 'Junior Data Analyst (awaiting approval)', description: 'Dashboards and reporting.', skills: ['python', 'sql'], location: 'Mohali', workMode: 'onsite', minExp: 0, ctcRange: { min: 4, max: 7 }, status: 'pending' }),
    J(rec2, globex, { title: 'Frontend Developer (React)', description: 'Craft accessible, fast user interfaces.', skills: ['react', 'typescript'], location: 'Remote', workMode: 'remote', minExp: 0, ctcRange: { min: 6, max: 12 }, status: 'approved' }),
    J(rec2, globex, { title: 'ML Engineer', description: 'Train and deploy models.', skills: ['python', 'ml'], location: 'Hyderabad', workMode: 'hybrid', minExp: 2, ctcRange: { min: 15, max: 28 }, status: 'pending' }),
  ]);
  const [backend, fullstack, devops, , frontend] = jobs;

  const [asha, kabir, meera, dev] = extra;
  const apply = async (job, user, stage, path = []) => {
    const p = await CandidateProfile.findOne({ userId: user._id });
    const r = p.resumes[0];
    const history = [{ stage: 'applied', changedBy: user._id }, ...path.map((s) => ({ stage: s, changedBy: job.recruiterId }))];
    return Application.create({ jobId: job._id, candidateId: user._id, resumeUrl: r.url, resumeFileId: r.fileId, coverNote: 'I would love to contribute to this role.', stage, stageHistory: history });
  };
  await apply(backend, cand, 'applied');
  await apply(backend, asha, 'interview', ['shortlisted', 'interview']);
  await apply(backend, meera, 'shortlisted', ['shortlisted']);
  await apply(backend, dev, 'rejected', ['rejected']);
  await apply(fullstack, asha, 'offered', ['shortlisted', 'interview', 'offered']);
  await apply(fullstack, kabir, 'applied');
  await apply(devops, meera, 'applied');
  await apply(frontend, kabir, 'shortlisted', ['shortlisted']);
  await SavedJob.create({ userId: cand._id, jobId: fullstack._id });

  console.log(`\nSeeded. All demo accounts use password: ${PASSWORD}`);
  Object.values(DEMO).forEach((u) => console.log(`  ${u.email}`));
  await mongoose.disconnect();
};
main().catch((e) => { console.error(e); process.exit(1); });
