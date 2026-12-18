const Repo = require('../models/Repo');
const Run = require('../models/Run');
const Job = require('../models/Job');

// Lifecycle order used to prevent delayed earlier events from overwriting newer state.
const STATUS_RANK = {
  queued: 1,
  waiting: 1,
  requested: 1,
  pending: 1,
  in_progress: 2,
  completed: 3,
};

function parseDate(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function computeDurationMs(startedAt, completedAt) {
  if (!startedAt || !completedAt) return null;
  return Math.max(0, completedAt.getTime() - startedAt.getTime());
}

function isIncomingRunStale(existing, incomingAttempt, incomingStatus, incomingUpdatedAt) {
  if (!existing) return false;

  const existingAttempt = existing.runAttempt || 1;
  if (incomingAttempt < existingAttempt) return true;
  if (incomingAttempt > existingAttempt) return false;

  const existingRank = STATUS_RANK[existing.status] || 0;
  const incomingRank = STATUS_RANK[incomingStatus] || 0;
  if (incomingRank < existingRank) return true;

  if (
    incomingRank === existingRank &&
    existing.githubUpdatedAt &&
    incomingUpdatedAt &&
    incomingUpdatedAt < existing.githubUpdatedAt
  ) {
    return true;
  }

  return false;
}

function isIncomingJobStale(existing, incomingStatus, incomingCompletedAt) {
  if (!existing) return false;

  const existingRank = STATUS_RANK[existing.status] || 0;
  const incomingRank = STATUS_RANK[incomingStatus] || 0;
  if (incomingRank < existingRank) return true;

  if (
    incomingRank === existingRank &&
    existing.completedAt &&
    incomingCompletedAt &&
    incomingCompletedAt < existing.completedAt
  ) {
    return true;
  }

  return false;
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
 * Idempotently stores or updates a GitHub Actions workflow_run without letting
 * older/stale deliveries overwrite newer run state, and backfills early jobs.
 */
async function processWorkflowRun(payload) {
  await upsertRepo(payload.repository);

  const wr = payload.workflow_run;
  const repoFullName = payload.repository.full_name;
  const branch = wr.head_branch || 'unknown';
  const runAttempt = wr.run_attempt || 1;
  const githubUpdatedAt = parseDate(wr.updated_at);

  const existing = await Run.findOne({ githubRunId: wr.id });
  if (isIncomingRunStale(existing, runAttempt, wr.status, githubUpdatedAt)) {
    return existing;
  }

  const startedAt = parseDate(wr.run_started_at) || parseDate(wr.created_at);
  const completedAt = wr.status === 'completed' ? githubUpdatedAt : null;
  const durationMs = computeDurationMs(startedAt, completedAt);

  const runDoc = await Run.findOneAndUpdate(
    { githubRunId: wr.id },
    {
      $set: {
        repoFullName,
        workflowName: wr.name,
        branch,
        commitSha: wr.head_sha,
        status: wr.status,
        conclusion: wr.conclusion ?? null,
        runAttempt,
        htmlUrl: wr.html_url || null,
        startedAt,
        completedAt,
        durationMs,
        githubUpdatedAt,
      },
    },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  );

  // Backfill metadata on any workflow_job records that arrived before workflow_run.
  await Job.updateMany(
    { githubRunId: wr.id, workflowName: null },
    { $set: { workflowName: wr.name } }
  );
  await Job.updateMany(
    { githubRunId: wr.id, branch: null },
    { $set: { branch } }
  );
  await Job.updateMany(
    { githubRunId: wr.id, commitSha: null },
    { $set: { commitSha: wr.head_sha } }
  );

  return runDoc;
}

/**
 * Idempotently stores or updates a GitHub Actions workflow_job and its steps.
 * Does not require the parent Run document to exist yet.
 */
async function processWorkflowJob(payload) {
  await upsertRepo(payload.repository);

  const wj = payload.workflow_job;
  const repoFullName = payload.repository.full_name;
  const completedAt = parseDate(wj.completed_at);

  const existing = await Job.findOne({ githubJobId: wj.id });
  if (isIncomingJobStale(existing, wj.status, completedAt)) {
    return existing;
  }

  // Enrich missing workflowName/branch/commitSha from the parent Run if it already arrived.
  const parentRun = await Run.findOne({ githubRunId: wj.run_id }).lean();
  const startedAt = parseDate(wj.started_at);
  const durationMs = computeDurationMs(startedAt, completedAt);

  const steps = (wj.steps || []).map((step) => ({
    number: step.number,
    name: step.name,
    status: step.status ?? null,
    conclusion: step.conclusion ?? null,
    startedAt: parseDate(step.started_at),
    completedAt: parseDate(step.completed_at),
  }));

  return Job.findOneAndUpdate(
    { githubJobId: wj.id },
    {
      $set: {
        githubRunId: wj.run_id,
        repoFullName,
        workflowName: wj.workflow_name || (parentRun ? parentRun.workflowName : null),
        name: wj.name,
        commitSha: wj.head_sha || (parentRun ? parentRun.commitSha : null),
        branch: wj.head_branch || (parentRun ? parentRun.branch : null),
        runAttempt: wj.run_attempt || (parentRun ? parentRun.runAttempt : 1),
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
