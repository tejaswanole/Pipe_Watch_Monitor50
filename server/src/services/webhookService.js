const Repo = require('../models/Repo');
const Run = require('../models/Run');
const Job = require('../models/Job');

function parseDate(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function computeDurationMs(startedAt, completedAt) {
  if (!startedAt || !completedAt) return null;
  return Math.max(0, completedAt.getTime() - startedAt.getTime());
}

async function upsertRepo(repository) {
  return Repo.findOneAndUpdate(
    { githubId: repository.id },
    {
      $set: {
        fullName: repository.full_name,
        htmlUrl: repository.html_url || null,
      },
    },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  );
}

/**
 * Idempotently stores or updates a GitHub Actions workflow_run and links any
 * early-arriving workflow_job records with the same githubRunId.
 */
async function processWorkflowRun(payload) {
  const repoDoc = await upsertRepo(payload.repository);
  const wr = payload.workflow_run;

  const startedAt = parseDate(wr.run_started_at) || parseDate(wr.created_at);
  const completedAt = wr.status === 'completed' ? parseDate(wr.updated_at) : null;
  const durationMs = computeDurationMs(startedAt, completedAt);

  const runDoc = await Run.findOneAndUpdate(
    { githubRunId: wr.id },
    {
      $set: {
        repo: repoDoc._id,
        workflowName: wr.name,
        branch: wr.head_branch || 'unknown',
        commitSha: wr.head_sha,
        status: wr.status,
        conclusion: wr.conclusion ?? null,
        attempt: wr.run_attempt || 1,
        runNumber: wr.run_number ?? null,
        htmlUrl: wr.html_url || null,
        startedAt,
        completedAt,
        durationMs,
      },
    },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  );

  // Link jobs if workflow_job webhooks arrived before workflow_run.
  await Job.updateMany(
    { githubRunId: wr.id, run: null },
    { $set: { run: runDoc._id } }
  );

  return runDoc;
}

/**
 * Idempotently stores or updates a GitHub Actions workflow_job and its steps.
 */
async function processWorkflowJob(payload) {
  const repoDoc = await upsertRepo(payload.repository);
  const wj = payload.workflow_job;

  const runDoc = await Run.findOne({ githubRunId: wj.run_id });
  const startedAt = parseDate(wj.started_at);
  const completedAt = parseDate(wj.completed_at);
  const durationMs = computeDurationMs(startedAt, completedAt);

  const steps = (wj.steps || []).map((step) => ({
    name: step.name,
    status: step.status ?? null,
    conclusion: step.conclusion ?? null,
    number: step.number,
  }));

  return Job.findOneAndUpdate(
    { githubJobId: wj.id },
    {
      $set: {
        run: runDoc ? runDoc._id : null,
        githubRunId: wj.run_id,
        repo: repoDoc._id,
        name: wj.name,
        commitSha: wj.head_sha || (runDoc ? runDoc.commitSha : null),
        status: wj.status,
        conclusion: wj.conclusion ?? null,
        startedAt,
        completedAt,
        durationMs,
        steps,
      },
    },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  );
}

module.exports = {
  processWorkflowRun,
  processWorkflowJob,
};
