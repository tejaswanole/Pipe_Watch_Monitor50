# PipeWatch

A CI/CD pipeline health dashboard built on the MERN stack (MongoDB, Express, React, Node.js). PipeWatch ingests GitHub Actions webhook events, stores workflow runs, jobs, and steps in MongoDB, and surfaces build reliability metrics, failure hotspots, slow runs, and flaky-job detection in a clean dashboard.

## Problem It Solves

GitHub Actions shows red builds one run at a time, making it hard for teams to answer:
- *Which workflow or step fails most often?*
- *Are builds getting slower compared to recent runs?*
- *Is a failure a real regression or a flaky test?*

PipeWatch aggregates every `workflow_run` and `workflow_job` event into actionable trends, rankings, and plain-language diagnostics.

## Features

- **Signed GitHub Webhook Ingestion (`POST /api/webhooks/github`):** Verifies `X-Hub-Signature-256` HMAC-SHA256 against the raw request body using `crypto.timingSafeEqual`, validates payloads with Zod, and upserts idempotently even when `workflow_job` events arrive before `workflow_run` or older events arrive late.
- **Pipeline Analytics & Filters:** Tracks success rate, average duration, runs per day, failures by workflow, and branch red-to-green recovery time, filterable by repository, branch, workflow, status, and date range.
- **Flaky-Job Detection & Score:** Flags a job as flaky if it both failed and passed on the same commit SHA (re-run evidence) or has a flakiness score `>= 40` across at least 5 executions (`flips / (n - 1) * 100` over the last up to 20 branch runs).
- **Most-Failing-Step Ranking & Slowdown Detection:** Ranks failing steps across jobs and flags runs whose `durationMs` exceeds `mean + 2 * stddev` of the previous 5–20 runs of the same workflow.
- **Rule-Based Insights:** Generates plain-language recommendations (no external AI APIs).
- **JWT Auth & Public SVG Badge:** Protects `/api/*` endpoints with Bearer JWTs and exposes a live public pass-rate badge at `GET /api/badge/:owner/:repo.svg`.
- **React Dashboard:** Dark/light theme UI with summary cards, Recharts visualizations, dedicated Runs, Flaky Jobs, Insights, and Run Detail (Gantt timeline + expandable steps) pages.

## Tech Stack

- **Database:** MongoDB 7 + Mongoose
- **Backend:** Node.js, Express 5, Zod, JSON Web Token (`jsonwebtoken`), `bcryptjs`, `helmet`, `cors`, `dotenv`
- **Frontend:** React 18, Vite, React Router, Axios, Recharts, Lucide Icons, plain CSS
- **Testing:** Jest + Supertest + `mongodb-memory-server`
- **DevOps:** Docker, Docker Compose, GitHub Actions, `ngrok`

## Architecture

```mermaid
flowchart LR
  GH["GitHub Actions (Demo Repo)"] -->|Signed Webhook| NG["ngrok HTTPS Tunnel"]
  NG -->|POST /api/webhooks/github| EX["Express API (HMAC + Zod)"]
  EX -->|Idempotent Upsert| DB[("MongoDB (Repo, Run, Job, User)")]
  DB --> ST["Stats, Flaky & Insights Services"]
  ST -->|JWT-Protected REST API| UI["React Dashboard (Vite)"]
```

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

3. **Install dependencies (for local dev or running tests):**
   ```powershell
   cd server
   npm install
   cd ..\client
   npm install
   ```

## Run Steps

### Option A: One-Command Full Stack (Docker Compose)
Runs `mongo:7`, `server` (`:5000`), and `client` (`:5173`):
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
4. Run the Jest + Supertest suite (15 tests using `mongodb-memory-server`):
   ```powershell
   cd server
   npm test
   ```

## Connecting the Demo Repo with ngrok

Demo CI repo: `https://github.com/tejaswanole/Pipe_Watch_Monitor50_demo` (runs `lint`, `unit-tests`, `flaky-integration`, and `build`).

1. Start a tunnel to the local backend:
   ```powershell
   ngrok http 5000
   ```
2. In the demo repo on GitHub, open **Settings → Webhooks → Add webhook**:
   - **Payload URL:** `https://<your-ngrok-host>/api/webhooks/github`
   - **Content type:** `application/json`
   - **Secret:** must match `GITHUB_WEBHOOK_SECRET` in `server/.env`
   - **Events:** select **Let me select individual events** → check **Workflow runs** and **Workflow jobs**
3. Push a commit to the demo repo (`[fail]` in the commit message triggers a `build` failure) and watch events appear in PipeWatch.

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

## Screenshots / Demo

- *Placeholder: Add dashboard screenshot (`docs/screenshots/dashboard.png`)*
- *Placeholder: Add flaky jobs & run detail screenshot (`docs/screenshots/run-detail.png`)*
- *Placeholder: Add demo video link here*

## Known Limitations

- Single seeded admin role (`POST /api/auth/login`); user registration and multi-tenant organizations are out of scope.
- GitHub `workflow_run` webhook payloads do not include commit messages or raw step logs, so the UI displays commit SHAs and step status/conclusion rather than log output.
- Flakiness and slowdown detection use rule-based thresholds over recent runs rather than adaptive ML models.
- Local webhook testing requires an active `ngrok` tunnel when running on a developer laptop.

## Future Work

- Slack / Discord alerts when a branch stays red past a recovery threshold or a job crosses a flakiness score limit.
- Multi-user RBAC and GitHub OAuth sign-in.
- Storing job log snippets via the GitHub Actions REST API for failed steps.

## AI Development Experience (Code0 Log)

Detailed verification notes are tracked in [docs/code0-log.md](docs/code0-log.md).

1. **Code0 Task #1 (Setup & Architecture):** *Placeholder — describe how Code0 explained `app.js` / `server.js` separation and `rawBody` capture, what you verified, and outcome.*
2. **Code0 Task #2 (Webhook Security & Idempotency):** *Placeholder — describe Code0 review of HMAC timing-safe comparison or out-of-order upserts, what you verified, and outcome.*
3. **Code0 Task #3 (Analytics & Flaky Detection):** *Placeholder — describe Code0 help with flakiness score / slowdown formulas, what you verified, and outcome.*
4. **Code0 Task #4 (Frontend / Tests):** *Placeholder — describe Code0 help on React components or Jest tests, what you verified, and outcome.*
