require('dotenv').config();

const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const User = require('./models/User');
const Repo = require('./models/Repo');
const Run = require('./models/Run');
const Job = require('./models/Job');

const REPO_FULL_NAME = 'tejaswanole/Pipe_Watch_Monitor50_demo';

function hoursAgo(hours) {
  return new Date(Date.now() - hours * 60 * 60 * 1000);
}

function buildSteps(jobName, conclusion) {
  const stepTemplates = {
    lint: ['Checkout code', 'Setup Node.js', 'Run ESLint'],
    'unit-tests': ['Checkout code', 'Install dependencies', 'Run Jest unit tests'],
    'flaky-integration': ['Checkout code', 'Start test DB', 'Run integration suite'],
    build: ['Checkout code', 'Install dependencies', 'Compile production bundle'],
    'e2e-smoke': ['Checkout code', 'Boot preview server', 'Run Playwright smoke tests'],
  };

  const names = stepTemplates[jobName] || ['Checkout code', 'Run task'];
  return names.map((name, idx) => {
    const isLast = idx === names.length - 1;
    return {
      number: idx + 1,
      name,
      status: 'completed',
      conclusion: isLast ? conclusion : 'success',
    };
  });
}

async function seed() {
  await connectDB();

  const adminEmail = (process.env.ADMIN_EMAIL || 'admin@pipewatch.local').toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || 'admin1234';
  const passwordHash = await bcrypt.hash(adminPassword, 10);

  await User.findOneAndUpdate(
    { email: adminEmail },
    { $set: { passwordHash, role: 'admin' } },
    { upsert: true, returnDocument: 'after' }
  );

  await Repo.findOneAndUpdate(
    { fullName: REPO_FULL_NAME },
    {
      $set: {
        githubId: 900001,
        fullName: REPO_FULL_NAME,
        htmlUrl: `https://github.com/${REPO_FULL_NAME}`,
      },
    },
    { upsert: true, returnDocument: 'after' }
  );

  const runsSeed = [
    // Demo CI Pipeline: steady ~40s baseline, then a slow 185s run at 910008
    { id: 910001, wf: 'Demo CI Pipeline', branch: 'main', sha: 'sha-1001', conclusion: 'success', attempt: 1, hours: 96, dur: 39000 },
    { id: 910002, wf: 'Demo CI Pipeline', branch: 'main', sha: 'sha-1002', conclusion: 'success', attempt: 2, hours: 84, dur: 42000 },
    { id: 910003, wf: 'Demo CI Pipeline', branch: 'main', sha: 'sha-1003', conclusion: 'failure', attempt: 1, hours: 72, dur: 41000 },
    { id: 910004, wf: 'Demo CI Pipeline', branch: 'main', sha: 'sha-1004', conclusion: 'success', attempt: 1, hours: 70, dur: 38500 },
    { id: 910005, wf: 'Demo CI Pipeline', branch: 'main', sha: 'sha-1005', conclusion: 'failure', attempt: 1, hours: 48, dur: 40500 },
    { id: 910006, wf: 'Demo CI Pipeline', branch: 'main', sha: 'sha-1006', conclusion: 'success', attempt: 1, hours: 47, dur: 41200 },
    { id: 910007, wf: 'Demo CI Pipeline', branch: 'feat/auth', sha: 'sha-1007', conclusion: 'success', attempt: 1, hours: 24, dur: 39500 },
    { id: 910008, wf: 'Demo CI Pipeline', branch: 'main', sha: 'sha-1008', conclusion: 'success', attempt: 1, hours: 6, dur: 185000 },
    // Nightly E2E workflow
    { id: 910009, wf: 'Nightly E2E', branch: 'main', sha: 'sha-2001', conclusion: 'success', attempt: 1, hours: 60, dur: 92000 },
    { id: 910010, wf: 'Nightly E2E', branch: 'feat/auth', sha: 'sha-2002', conclusion: 'failure', attempt: 1, hours: 36, dur: 88000 },
    { id: 910011, wf: 'Nightly E2E', branch: 'feat/auth', sha: 'sha-2003', conclusion: 'success', attempt: 1, hours: 18, dur: 95000 },
    { id: 910012, wf: 'Nightly E2E', branch: 'main', sha: 'sha-2004', conclusion: 'success', attempt: 1, hours: 3, dur: 90000 },
  ];

  for (const r of runsSeed) {
    const startedAt = hoursAgo(r.hours);
    const completedAt = new Date(startedAt.getTime() + r.dur);
    await Run.findOneAndUpdate(
      { githubRunId: r.id },
      {
        $set: {
          githubRunId: r.id,
          repoFullName: REPO_FULL_NAME,
          workflowName: r.wf,
          branch: r.branch,
          commitSha: r.sha,
          status: 'completed',
          conclusion: r.conclusion,
          runAttempt: r.attempt,
          htmlUrl: `https://github.com/${REPO_FULL_NAME}/actions/runs/${r.id}`,
          startedAt,
          completedAt,
          durationMs: r.dur,
          githubUpdatedAt: completedAt,
        },
      },
      { upsert: true }
    );
  }

  let nextJobId = 920001;
  const jobsSeed = [];

  // Re-run evidence on sha-1002: flaky-integration failed attempt 1, passed attempt 2
  jobsSeed.push({
    githubJobId: nextJobId++,
    githubRunId: 910002,
    workflowName: 'Demo CI Pipeline',
    name: 'flaky-integration',
    commitSha: 'sha-1002',
    branch: 'main',
    runAttempt: 1,
    conclusion: 'failure',
    hours: 84.2,
    dur: 18000,
  });

  // Jobs for each Demo CI Pipeline run (flaky-integration alternates pass/fail)
  const flakyPattern = {
    910001: 'success',
    910002: 'success', // attempt 2 pass on sha-1002
    910003: 'failure',
    910004: 'success',
    910005: 'failure',
    910006: 'success',
    910007: 'success',
    910008: 'success',
  };

  for (const r of runsSeed.filter((x) => x.wf === 'Demo CI Pipeline')) {
    const unitConclusion = r.id === 910003 ? 'failure' : 'success';
    const buildConclusion = r.id === 910003 || r.id === 910005 ? 'failure' : 'success';

    for (const [name, conclusion, dur] of [
      ['lint', 'success', 8000],
      ['unit-tests', unitConclusion, 14000],
      ['flaky-integration', flakyPattern[r.id], r.id === 910008 ? 140000 : 19000],
      ['build', buildConclusion, 12000],
    ]) {
      jobsSeed.push({
        githubJobId: nextJobId++,
        githubRunId: r.id,
        workflowName: r.wf,
        name,
        commitSha: r.sha,
        branch: r.branch,
        runAttempt: r.attempt,
        conclusion,
        hours: r.hours,
        dur,
      });
    }
  }

  for (const r of runsSeed.filter((x) => x.wf === 'Nightly E2E')) {
    jobsSeed.push({
      githubJobId: nextJobId++,
      githubRunId: r.id,
      workflowName: r.wf,
      name: 'e2e-smoke',
      commitSha: r.sha,
      branch: r.branch,
      runAttempt: r.attempt,
      conclusion: r.conclusion,
      hours: r.hours,
      dur: r.dur,
    });
  }

  for (const j of jobsSeed) {
    const startedAt = hoursAgo(j.hours);
    const completedAt = new Date(startedAt.getTime() + j.dur);
    await Job.findOneAndUpdate(
      { githubJobId: j.githubJobId },
      {
        $set: {
          githubJobId: j.githubJobId,
          githubRunId: j.githubRunId,
          repoFullName: REPO_FULL_NAME,
          workflowName: j.workflowName,
          name: j.name,
          commitSha: j.commitSha,
          branch: j.branch,
          runAttempt: j.runAttempt,
          status: 'completed',
          conclusion: j.conclusion,
          startedAt,
          completedAt,
          durationMs: j.dur,
          steps: buildSteps(j.name, j.conclusion),
        },
      },
      { upsert: true }
    );
  }

  console.log(
    `Seed complete: admin=${adminEmail}, runs=${runsSeed.length}, jobs=${jobsSeed.length}`
  );
  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
