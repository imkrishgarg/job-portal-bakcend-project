# Job Portal & Applicant Tracking System (MERN)

Implements **Project 10: Job Portal & Applicant Tracking System** (Hitbullseye, *20 Complete MERN Projects with Deployment*).
Candidates build profiles, upload resumes and apply. Recruiters post jobs and move applicants through a pipeline. Admins approve jobs and manage users.

- `server/` — Node.js, Express, Mongoose, JWT + role middleware, multer, Nodemailer, express-validator
- `client/` — React 18 (Vite), Zustand, React Router v6, Tailwind CSS, react-hook-form + Zod, react-dropzone

## Run locally

```bash
# 1. API
cd server && cp .env.example .env      # set MONGODB_URI and a 32+ char JWT_SECRET
npm install
npm run seed                           # demo data (add --reset to rebuild)
npm run dev                            # http://localhost:5000

# 2. Web app
cd ../client && npm install
npm run dev                            # http://localhost:5173 (proxies /api to :5000)
```

Tests (needs a reachable MongoDB; defaults to `mongodb://127.0.0.1:27018`, override with `TEST_MONGODB_URI`):

```bash
cd server && npm test
```

## Demo credentials (seeded staging data only)

Password for every account: **`Demo@12345`** (override with `DEMO_PASSWORD` when seeding)

| Role | Email |
|---|---|
| Candidate | `candidate@demo.com` |
| Recruiter | `recruiter@demo.com` (Acme, owns 4 jobs and applicants) |
| Recruiter (second company, for isolation checks) | `recruiter2@demo.com` |
| Admin | `admin@demo.com` |

`npm run seed` refuses to run with `NODE_ENV=production` unless `--force` is passed. **Production uses real accounts; do not seed it.** Admins can only be created by the seed script, never through public registration.

## Deployment (per the spec's blueprint)

| Part | Where | Notes |
|---|---|---|
| Database | MongoDB Atlas | set `MONGODB_URI` |
| API | Render (Web Service, root `server/`, start `npm start`) | set every var in `server/.env.example`; `NODE_ENV=production`, `CLIENT_ORIGINS=<vercel url>`, `STORAGE_DRIVER=s3` |
| Web | Vercel (root `client/`, build `npm run build`) | `VITE_API_URL=<render url>`; `vercel.json` provides the SPA rewrite |
| Resumes | **Private** S3 bucket (block all public access) | server uses presigned URLs; give the API's IAM user only `s3:PutObject`/`s3:GetObject` on the bucket |

Use `STORAGE_DRIVER=local` only for development: Render's disk is ephemeral.
After deploying, run the post-deploy check from the spec: log in as `candidate@demo.com`, copy a resume `/api/files/<id>` URL, and confirm that a different candidate or `recruiter2@demo.com` gets **404** and an anonymous request gets **401**.

## Requirement traceability

| Spec requirement | Implementation |
|---|---|
| Roles: candidate / recruiter / admin; JWT + role middleware | `middleware/auth.js`; role re-read from DB on every request |
| Faceted search `GET /api/jobs?role&location&minExp&ctc&skills&page` (+`workMode`) | `routes/jobs.js`; compound indexes in `models/Job.js` |
| `POST /api/jobs` (recruiter), `PATCH /api/jobs/:id`, `PATCH /api/jobs/:id/close` | `routes/jobs.js`, owner-only |
| `POST /api/applications`, `GET /api/applications/me` | `routes/applications.js`; unique `{jobId, candidateId}` index |
| `GET /api/jobs/:id/applicants` (owner only, ranked) | `routes/jobs.js` |
| `PATCH /api/applications/:id/stage` + server-side state machine | `utils/constants.js` `TRANSITIONS`, atomic conditional update |
| `POST /api/uploads/resume`, `GET /api/files/:id` (signed, access-controlled) | `routes/uploads.js`, `services/fileTokens.js`, `services/storage.js` |
| PDF/DOCX only, max 2 MB, validated server-side | mime + extension + file signature check in `routes/uploads.js` |
| Notification email on status change, templated | `services/mailer.js` |
| Aggregation pipelines: recruiter funnel, platform analytics | `routes/recruiter.js`, `routes/admin.js` |
| Saved jobs, job alerts, profile-completion score | `routes/saved.js`, `services/alerts.js`, `services/scoring.js` |
| Admin: approve jobs, manage users, analytics | `routes/admin.js` |
| helmet, CORS whitelist, rate limiting (login + apply), mongo-sanitize | `app.js`, `middleware/rateLimit.js` |
| IDOR prevention | `services/access.js`; non-owned resources return 404 |

## Decisions where the spec is silent (please review)

1. **Stage transitions:** `applied → shortlisted | rejected`, `shortlisted → interview | rejected`, `interview → offered | rejected`, `offered → rejected`; `rejected` is terminal. Invalid moves return **409**.
2. **Job status:** `pending → approved | rejected`, `approved → closed`. New jobs are `pending` and invisible to candidates until an admin approves.
3. **"Ranked applicants":** ordered by percentage of the job's required skills the candidate has, ties broken by earliest application.
4. **Search params:** `role` matches the job title (case-insensitive substring). `minExp` is the candidate's years of experience (returns jobs requiring at most that). `ctc` is a number or a `min-max` band in LPA, matched by range overlap. `skills` is comma-separated and **all** must match.
5. **Profile completion:** headline 15, skills 20, experience 10, education 15, resume 25, expected CTC 10, portfolio link 5.
6. **Job alerts:** an alert has role / location / work mode / skills criteria. Matching candidates get an email when an admin approves a matching job.
7. **File access:** the owning candidate, or a recruiter who owns a job that has an application using that file. **Admins are not granted resume access.** `GET /api/files/:id/link` issues a short-lived (default 120 s) signed link bound to the user; ownership is re-checked when it is used.
8. **Added minimal models/fields** the spec references but does not define: `Company`, `FileAsset`, `SavedJob`, `JobAlert`, `User.isActive`, `CandidateProfile.portfolioLinks`, `resumes[].fileId`, `Application.resumeFileId`.
9. **Additional endpoints** (the spec lists only a subset): auth, `/api/profile/me`, `/api/applications/:id/notes`, `/api/saved-jobs`, `/api/alerts`, `/api/recruiter/analytics`, `/api/admin/*`, `/api/files/:id/link`.
10. **Manage users** = list, search, enable/disable (a disabled user's tokens and signed links stop working immediately). Deleting users is not implemented.

## AI resume match (OpenAI)

Candidates can check how well a resume fits a job (button on the job page). Recruiters can analyse an applicant's resume against their own job (on the applicants page).
The server extracts text from the stored PDF/DOCX, sends it with the job details to OpenAI, and returns a validated JSON result: score (0-100), summary, matched skills, missing skills, suggestions.

- **Setup:** set `OPENAI_API_KEY` and `OPENAI_MODEL` in `server/.env`. Without them the endpoints answer `503` and the rest of the app is unaffected.
- **Endpoints:** `POST /api/ai/resume-match` (candidate: `{jobId, resumeId}`) and `POST /api/ai/applications/:id/match` (recruiter who owns the job).
- **Safety:** key only on the server; a candidate can analyse only their own resumes and only approved jobs; a recruiter only applicants of their own jobs; resume text is treated as untrusted data in the prompt; the model's JSON is validated and the score clamped; at most 12,000 characters are sent; requests use `store: false`; nothing is saved; limited to 20 calls per user per hour (`AI_RATE_LIMIT_PER_HOUR`).
- **Tests:** run with a mocked OpenAI client. The real API has not been called from the test environment, so do one manual check with your key.

## Not built (spec marks them optional or stretch)

Google Places autocomplete, Arbeitnow/Remotive seeding, SendGrid (Nodemailer SMTP is used), and the other stretch goals (Socket.io, interview scheduling, Redis caching). The resume match stretch goal is implemented with OpenAI.
