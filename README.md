# PipeWatch

![PipeWatch CI](https://github.com/tejaswanole/Pipe_Watch_Monitor50/actions/workflows/ci.yml/badge.svg)
![Demo Pipeline Pass Rate](https://pipewatch-server.onrender.com/api/badge/tejaswanole/Pipe_Watch_Monitor50_demo.svg)

A CI/CD pipeline health dashboard built on the **MERN stack** (MongoDB, Express, React, Node.js). PipeWatch ingests GitHub Actions webhook events, stores workflow runs, jobs, and steps in MongoDB, and surfaces build reliability metrics, failure hotspots, slow runs, and flaky-job detection in a clean dark/light UI.

## Live Deployment

- **Frontend (Vercel):** https://pipe-watch-monitor50.vercel.app/
- **Backend API (Render):** https://pipewatch-server.onrender.com/api/health
- **Demo Event Generator Repo:** https://github.com/tejaswanole/Pipe_Watch_Monitor50_demo
- **Live SVG Badge:** `https://pipewatch-server.onrender.com/api/badge/tejaswanole/Pipe_Watch_Monitor50_demo.svg`

*(Note: The Render free-tier instance spins down after 15 minutes of inactivity, so the first request after idle may take ~30–50 seconds to wake up.)*

---

## Problem It Solves

GitHub Actions shows red builds one run at a time, making it hard for teams to answer:
- *Which workflow, job, or step fails most often?*
- *Are builds getting slower compared to recent runs?*
- *Is a failure a real code regression or a flaky test?*

PipeWatch aggregates every `workflow_run` and `workflow_job` event into trends, rankings, and plain-language diagnostics.

---

## Features

- **Signed GitHub Webhook Ingestion (`POST /api/webhooks/github`):**
  - Verifies `X-Hub-Signature-256` HMAC-SHA256 against the exact raw request bytes (`req.rawBody`) using constant-time comparison (`crypto.timingSafeEqual`).
  - Validates `workflow_run` and `workflow_job` payloads with Zod; handles `ping` (`200`) and ignores unsupported events (`202`).
  - Idempotent upserts by `githubRunId` / `githubJobId` with status-rank and timestamp guards so duplicate deliveries or delayed earlier events cannot overwrite newer state.
  - Stores `Job` documents by numeric `githubRunId` so jobs arriving before their parent `workflow_run` still persist and get backfilled automatically.
- **Analytics & Detection Engine:**
  - **Summary & Trends:** Success rate, average duration, runs per day, failures by workflow, and red-to-green branch recovery time, filterable by repository, branch, workflow, status, and date range.
  - **Flaky-Job Detection:** Flags a job as flaky if **(a)** it both failed and passed on the same `(repoFullName, jobName, commitSha)` (re-run evidence), OR **(b)** its flakiness score is `>= 40` across at least 5 completed executions (`flips / (n - 1) * 100` over the last up to 20 branch runs).
  - **Most-Failing-Step Ranking:** Aggregates step failures across all jobs by failure count and failure rate.
  - **Slowdown Detection:** Flags any run whose `durationMs > mean + 2 * stddev` of the previous 5–20 completed runs of the same workflow.
  - **Rule-Based Insights:** Generates plain-English diagnostic sentences (no external AI APIs).
- **JWT Auth & Public SVG Badge:**
  - Protects all `/api/*` routes (except `/api/health`, `/api/webhooks/github`, `/api/badge/:owner/:repo.svg`, and `/api/auth/login`) with Bearer JWT authentication.
  - Serves a hand-crafted live pass-rate SVG badge at `GET /api/badge/:owner/:repo.svg`.
- **React Dashboard:**
  - Dark mode primary (`#0D1117` / `#161B22`) with Light mode toggle, collapsible sidebar, summary cards, Recharts charts, and dedicated **Dashboard**, **Runs**, **Flaky Jobs** (with recent pass/fail timeline), **Insights**, and **Run Detail** (Gantt timeline + expandable steps) pages.

---

## Tech Stack

- **Database:** MongoDB 7 (local Docker) / MongoDB Atlas + Mongoose 9
- **Backend:** Node.js 22, Express 5, Zod 4, `jsonwebtoken`, `bcryptjs`, `helmet`, `cors`, `dotenv`
- **Frontend:** React 18, Vite 5, React Router 6, Axios, Recharts, Lucide Icons, plain CSS
- **Testing:** Jest 30 + Supertest + `mongodb-memory-server`
- **DevOps & Hosting:** Docker, Docker Compose, GitHub Actions CI, Render (API), Vercel (UI), `ngrok` (local webhook tunnel)

---

## Architecture

```mermaid
flowchart LR
  GH["GitHub Actions\n(Pipe_Watch_Monitor50_demo)"] -->|Signed POST Webhook| API["Express API (Render / Local)\nHMAC-SHA256 + Zod"]
  API -->|Idempotent Upsert| DB[("MongoDB Atlas / mongo:7\nRepo, Run, Job, User")]
  DB --> SVC["Stats, Flaky, Slowdown &\nInsights Services"]
  SVC -->|JWT-Protected REST API| UI["React Dashboard\n(Vercel / Vite)"]
  DB -->|Live Pass Rate| SVG["Public SVG Badge\n/api/badge/:owner/:repo.svg"]
```

### Project Structure

```text
Pipe_Watch_Monitor50/
├── .github/workflows/ci.yml      # GitHub Actions CI running server Jest tests
├── docker-compose.yml            # Full-stack compose (mongo + server + client)
├── docs/code0-log.md             # Code0 VS Code extension usage log
├── server/
│   ├── Dockerfile                # Node 22 Alpine production server image
│   ├── jest.config.js
│   ├── .env.example
│   ├── src/
│   │   ├── app.js                # Express app (rawBody capture, routes, error handler)
│   │   ├── server.js             # DB connection + HTTP listener
│   │   ├── seed.js               # Idempotent admin user + demo runs/jobs seeder
│   │   ├── config/db.js
│   │   ├── models/               # Repo, Run, Job, User
│   │   ├── middleware/           # verifyGithubSignature, authMiddleware, errorHandler
│   │   ├── controllers/          # webhookController, authController, apiController, badgeController
│   │   ├── routes/               # webhookRoutes, authRoutes, apiRoutes, badgeRoutes
│   │   ├── services/             # webhookService, statsPure, statsService, insightsService, runsService
│   │   └── utils/                # ApiError, asyncHandler, webhookSchemas, apiSchemas
│   └── tests/                    # 15 Jest + Supertest + mongodb-memory-server tests
└── client/
    ├── Dockerfile                # Multi-stage Vite build + Nginx SPA image
    ├── nginx.conf                # SPA try_files fallback for Docker
    ├── vercel.json               # SPA rewrite rules for Vercel
    ├── .env.example
    └── src/
        ├── api/client.js         # Axios instance (VITE_API_URL + Bearer interceptor)
        ├── context/AuthContext.jsx
        ├── components/           # Layout, ProtectedRoute, StatusBadge
        ├── pages/                # LoginPage, DashboardPage, RunsPage, FlakyJobsPage, InsightsPage, RunDetailPage
        ├── styles/theme.css      # Dark/Light design tokens & responsive layout
        └── utils/formatters.js
```

---

## Setup Steps

1. **Clone the repository:**
   ```powershell
   git clone https://github.com/tejaswanole/Pipe_Watch_Monitor50.git
   cd Pipe_Watch_Monitor50
   ```

2. **Create environment files from examples:**
   ```powershell
   Copy-Item server\.env.example server\.env
   Copy-Item client\.env.example client\.env
   ```
   Edit `server/.env` to set `JWT_SECRET`, `GITHUB_WEBHOOK_SECRET`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD`.

3. **Install dependencies (for local dev or tests):**
   ```powershell
   cd server
   npm install
   cd ..\client
   npm install
   ```

### Environment Variables

| File | Variable | Purpose |
| --- | --- | --- |
| `server/.env` | `PORT` | Express listen port (`5000`) |
| `server/.env` | `MONGO_URI` | MongoDB connection string (Docker or Atlas) |
| `server/.env` | `JWT_SECRET` | Secret key for signing/verifying JWTs |
| `server/.env` | `GITHUB_WEBHOOK_SECRET` | Shared secret matching GitHub Webhook settings |
| `server/.env` | `CLIENT_URL` | Allowed CORS origin(s), comma-separated |
| `server/.env` | `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Seeded admin login credentials |
| `client/.env` | `VITE_API_URL` | Backend base URL (`http://localhost:5000/api` locally) |

---

## Run Steps

### Option A: One-Command Full Stack (Docker Compose)
*(Stop any local `npm run dev` terminals on ports `5000` / `5173` first.)*
```powershell
docker compose up -d --build
docker compose exec server node src/seed.js
```
Open `http://localhost:5173` and sign in with `ADMIN_EMAIL` / `ADMIN_PASSWORD` from `server/.env`.

### Option B: Local Development Mode
1. Start MongoDB:
   ```powershell
   docker compose up -d mongo
   ```
2. Seed the admin user and sample runs/jobs, then start the backend:
   ```powershell
   cd server
   npm run seed
   npm run dev
   ```
3. In a second terminal, start the React frontend:
   ```powershell
   cd client
   npm run dev
   ```

### Option C: Run Automated Tests
Runs 15 Jest + Supertest tests against an isolated `mongodb-memory-server`:
```powershell
cd server
npm test
```

---

## Connecting the Demo Repo (`Pipe_Watch_Monitor50_demo`)

Demo CI repo: https://github.com/tejaswanole/Pipe_Watch_Monitor50_demo (workflow jobs: `lint`, `unit-tests`, `flaky-integration` failing ~30% randomly, and `build` failing when commit message contains `[fail]`).

- **Live Cloud Webhook (Render):** Set Payload URL to `https://pipewatch-server.onrender.com/api/webhooks/github`.
- **Local Development Webhook (`ngrok`):**
  1. Run `ngrok http 5000` in PowerShell and copy the `https://...` forwarding URL.
  2. In `Pipe_Watch_Monitor50_demo` → **Settings → Webhooks → Add webhook**:
     - **Payload URL:** `https://<your-ngrok-host>/api/webhooks/github`
     - **Content type:** `application/json`
     - **Secret:** must match `GITHUB_WEBHOOK_SECRET` in `server/.env`
     - **Events:** select **Let me select individual events** → check **Workflow runs** and **Workflow jobs**
  3. Push a commit to the demo repo (`[fail]` in the commit message triggers a `build` failure) and watch events appear in PipeWatch.

---

## API Endpoints

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Health check (`{"status":"ok"}`) |
| `POST` | `/api/webhooks/github` | GitHub HMAC | Ingests `ping`, `workflow_run`, `workflow_job` |
| `GET` | `/api/badge/:owner/:repo.svg` | Public | Live SVG pass-rate badge |
| `POST` | `/api/auth/login` | Public | Issues Bearer JWT for admin user |
| `GET` | `/api/stats/summary` | JWT | Summary metrics, recovery time, available filter values |
| `GET` | `/api/stats/runs-per-day` | JWT | Daily passed/failed counts and average duration |
| `GET` | `/api/stats/workflows` | JWT | Runs and failure rate grouped by workflow |
| `GET` | `/api/jobs/flaky` | JWT | Flaky jobs with score, re-run flips, recent outcomes |
| `GET` | `/api/steps/failing` | JWT | Most-failing steps ranked by failure count |
| `GET` | `/api/runs` | JWT | Paginated runs list with filters and `isSlow` flag |
| `GET` | `/api/runs/:githubRunId` | JWT | Single run with its jobs and ordered steps |
| `GET` | `/api/insights` | JWT | Rule-based plain-language diagnostic insights |

---

## Screenshots / Demo

Live deployment: https://pipe-watch-monitor50.vercel.app/

### Dashboard — Summary Cards, Charts & Insights
![PipeWatch Dashboard](docs/screenshots/dashboard.png)

### Dashboard — Flaky Jobs & Most Failing Steps
![PipeWatch Flaky Jobs and Failing Steps](docs/screenshots/dashboard-tables.png)

### Flaky Jobs View & Recent Execution Timeline
![PipeWatch Flaky Jobs](docs/screenshots/flaky-jobs.png)

### Workflow Runs Table
![PipeWatch Runs](docs/screenshots/runs.png)

### Pipeline Insights & Failure Hotspots
![PipeWatch Insights](docs/screenshots/insights.png)

---

## Known Limitations

- Single seeded admin role (`POST /api/auth/login`); user registration and multi-tenant organizations are out of scope.
- GitHub `workflow_run` webhook payloads do not include commit messages or raw step logs, so the UI displays commit SHAs and step status/conclusion rather than log output.
- Flakiness and slowdown detection use rule-based thresholds over recent runs rather than adaptive ML models.
- Render's free tier sleeps after 15 minutes of inactivity (~30–50s wake-up latency); if a GitHub webhook times out during wake-up, it can be re-delivered from GitHub's Webhook Recent Deliveries tab.

## Future Work

- Slack / Discord alerts when a branch stays red past a recovery threshold or a job crosses a flakiness score limit.
- Multi-user RBAC and GitHub OAuth sign-in.
- Fetching failed step log snippets via the GitHub Actions REST API.

---

## AI Development Experience (Code0 Log)

Detailed verification notes are recorded in [docs/code0-log.md](docs/code0-log.md).

1. **Code0 Task #1 (Setup & Architecture):** *Add your verified summary from `docs/code0-log.md` Entry 1.*
2. **Code0 Task #2 (Webhook Security & Idempotency):** *Add your verified summary from `docs/code0-log.md` Entry 2.*
3. **Code0 Task #3 (Analytics & Flaky Detection):** *Add your verified summary from `docs/code0-log.md` Entry 3.*
4. **Code0 Task #4 (Frontend / Tests):** *Add your verified summary from `docs/code0-log.md` Entry 4.*
