# Single-service deployment on Render

Create a Render Blueprint from the `codex/job-portal-deploy` branch using the repository's root `render.yaml`. Enter a private Atlas connection string for `MONGODB_URI` with the database name `/jobportal`. Give the database user read/write access to that database and allow the Render service's outbound IP ranges in Atlas.

Render generates the JWT secret. Express serves the built React client and API at the same origin. Résumés use the private `resumeContents` collection. Existing files from local development need separate migration if you want to retain them. Configure SMTP and OpenAI separately to enable email delivery and AI matching.

Verify `/api/health`, `/login`, and a signed résumé download after deployment.

# Separate services with Vercel and S3

Do the steps in this order. Total time: about 45 minutes.

## 0. Before you start
- Push the project to GitHub. **Never commit `.env`.** Check `server/.env.example` contains placeholders only.
- If a real database password was ever committed, **change it in Atlas** (Database Access > Edit user > Edit password).
- Make a strong JWT secret: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`

## 1. MongoDB Atlas (database)
1. Use your cluster. Under **Database Access**, make a user with *Read and write to any database* (or only the `jobportal` database).
2. Under **Network Access**, add `0.0.0.0/0`. Render's free tier has no fixed IP, so this is required. A strong password + TLS is what protects the DB.
3. Connection string: `mongodb+srv://USER:PASSWORD@CLUSTER.mongodb.net/jobportal?retryWrites=true&w=majority`
   Keep **`/jobportal`** in the URL. Without a database name, Mongo uses a database called `test`.
   URL-encode special characters in the password (`@` becomes `%40`).

## 2. S3 bucket for resumes
Render's disk is erased on every deploy and restart, so resumes must not be stored there.
1. S3 > **Create bucket** (any name, nearest region). Keep **Block all public access = ON**.
2. IAM > **Create user** (for example `jobportal-api`) > attach this inline policy (replace the bucket name):
```json
{ "Version": "2012-10-17", "Statement": [{ "Effect": "Allow", "Action": ["s3:PutObject", "s3:GetObject"], "Resource": "arn:aws:s3:::YOUR-BUCKET/*" }] }
```
3. Create an **access key** for that user. You will paste it into Render, nowhere else.

## 3. Render (backend API)
1. **New > Web Service** > connect your GitHub repo.
2. **Root Directory:** `job-portal/server` (use `server` if the repo root is the project). **Build:** `npm install`. **Start:** `npm start`.
3. **Health Check Path:** `/api/health`
4. **Environment variables:**

| Name | Value |
|---|---|
| `NODE_ENV` | `production` |
| `MONGODB_URI` | the Atlas string from step 1 |
| `JWT_SECRET` | your 48-byte random value |
| `CLIENT_ORIGINS` | your Vercel URL, exact, no trailing slash, e.g. `https://my-jobportal.vercel.app` |
| `CLIENT_URL` | same Vercel URL |
| `PUBLIC_API_URL` | your Render URL, e.g. `https://my-jobportal-api.onrender.com` |
| `STORAGE_DRIVER` | `s3` |
| `S3_BUCKET`, `AWS_REGION` | your bucket and region |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | from step 2 |
| `OPENAI_API_KEY`, `OPENAI_MODEL` | optional, enables the AI feature |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` | optional, without them emails are only logged |

5. Deploy. Open `https://YOUR-API.onrender.com/api/health`. You should see `{"status":"ok"}`.
6. Free plan note: the service sleeps after inactivity, so the first request can take about 50 seconds. Open it once before your demo.

## 4. Vercel (frontend)
1. **Add New > Project** > import the repo. **Root Directory:** `job-portal/client`. Framework: Vite (build `npm run build`, output `dist`).
2. **Environment variable:** `VITE_API_URL` = your Render URL (no trailing slash).
3. Deploy. If your Vercel URL is different from what you put in `CLIENT_ORIGINS`, fix it on Render and redeploy the API.

## 5. Put demo data in the live database
Run the seed **from your own computer**, pointing at Atlas. The seed refuses to run when `NODE_ENV=production`, so do not set it locally.
```powershell
cd server
$env:MONGODB_URI="mongodb+srv://USER:PASSWORD@CLUSTER.mongodb.net/jobportal"
$env:JWT_SECRET="any-32-plus-character-string"
npm run seed
```
Demo logins are in the README. For a real launch, do not seed. Create your own admin by changing a user's `role` to `admin` in Atlas.

## 6. Post-deploy checks (from the project brief)
- [ ] Login works for all three roles on the live URL.
- [ ] Candidate uploads a resume; recruiter of a job they applied to can download it.
- [ ] **A different candidate cannot open the first candidate's resume** (404), and a logged-out request gets 401.
- [ ] Recruiter B cannot open recruiter A's applicant list (404).
- [ ] A second application to the same job is blocked (409).
- [ ] The S3 bucket has **no public access**: opening an object URL directly in the browser shows *Access Denied*.
- [ ] (If enabled) "Check my fit with AI" returns a score.

## Troubleshooting
| Problem | Fix |
|---|---|
| Browser shows a CORS error | `CLIENT_ORIGINS` must exactly equal the Vercel URL (https, no trailing slash). Redeploy the API. |
| Login works locally but not live | `VITE_API_URL` is missing or wrong. Redeploy the frontend after changing it. |
| API crashes at start with `JWT_SECRET must be at least 32 characters` | Use the long random value. |
| `MongooseServerSelectionError` | Atlas Network Access missing `0.0.0.0/0`, or a wrong password in the URI. |
| Resume upload fails with an S3 error | Check the bucket name, region, the IAM policy and the access keys. Look at the Render logs. |
| AI button says "not enabled" | Set both `OPENAI_API_KEY` and `OPENAI_MODEL` on Render, then redeploy. |
| AI says "service unavailable" | Render logs show the OpenAI status code. 401 = wrong key. 429 = no credits or rate limit. 404 = wrong model name. |
