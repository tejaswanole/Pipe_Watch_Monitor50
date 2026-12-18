const Run = require('../models/Run');
const Job = require('../models/Job');
const {
  computeSummaryStats,
  computeRunsPerDay,
  computeFailuresByWorkflow,
  evaluateJobsFlakiness,
  computeFailingSteps,
  flagSlowRuns,
  computeRecoveryTimes,
} = require('./statsPure');
const { generateInsights } = require('./insightsService');

function buildDateRangeQuery(from, to) {
  if (!from && !to) return null;
  const range = {};
  if (from) {
    const fromDate = new Date(from);
    if (!Number.isNaN(fromDate.getTime())) range.$gte = fromDate;
  }
  if (to) {
    const toDate = new Date(to);
    if (!Number.isNaN(toDate.getTime())) {
      // Include the full day when caller passes a date-only string (YYYY-MM-DD).
      if (typeof to === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(to.trim())) {
        toDate.setUTCHours(23, 59, 59, 999);
      }
      range.$lte = toDate;
    }
  }
  return Object.keys(range).length > 0 ? range : null;
}

function buildRunFilter({ repo, branch, workflow, status, conclusion, from, to } = {}) {
  const query = {};
  if (repo) query.repoFullName = repo;
  if (branch) query.branch = branch;
  if (workflow) query.workflowName = workflow;
  if (status) query.status = status;
  if (conclusion) query.conclusion = conclusion;

  const dateRange = buildDateRangeQuery(from, to);
  if (dateRange) query.startedAt = dateRange;

  return query;
}

function buildJobFilter({ repo, branch, workflow, from, to } = {}) {
  const query = {};
  if (repo) query.repoFullName = repo;
  if (branch) query.branch = branch;
  if (workflow) query.workflowName = workflow;

  const dateRange = buildDateRangeQuery(from, to);
  if (dateRange) query.startedAt = dateRange;

  return query;
}

async function getSummaryStats(filters = {}) {
  const [runs, jobs] = await Promise.all([
    Run.find(buildRunFilter(filters)).lean(),
    Job.find(buildJobFilter(filters)).lean(),
  ]);

  const summary = computeSummaryStats(runs);
  const flakyJobs = evaluateJobsFlakiness(jobs).filter((j) => j.isFlaky);
  const recovery = computeRecoveryTimes(runs);

  return {
    ...summary,
    flakyJobCount: flakyJobs.length,
    avgRecoveryMs: recovery.avgRecoveryMs,
  };
}

async function getRunsPerDay(filters = {}) {
  const runs = await Run.find(buildRunFilter(filters)).lean();
  return computeRunsPerDay(runs);
}

async function getFailuresByWorkflow(filters = {}) {
  const runs = await Run.find(buildRunFilter(filters)).lean();
  return computeFailuresByWorkflow(runs);
}

async function getFlakyJobs(filters = {}, { includeAll = false } = {}) {
  const jobs = await Job.find(buildJobFilter(filters)).lean();
  const evaluated = evaluateJobsFlakiness(jobs);
  return includeAll ? evaluated : evaluated.filter((j) => j.isFlaky);
}

async function getFailingSteps(filters = {}) {
  const jobs = await Job.find(buildJobFilter(filters)).lean();
  return computeFailingSteps(jobs);
}

async function getSlowRuns(filters = {}) {
  const runs = await Run.find(buildRunFilter(filters)).lean();
  const slowMap = flagSlowRuns(runs);
  return Array.from(slowMap.values()).filter((r) => r.isSlow);
}

async function getRecoveryStats(filters = {}) {
  const runs = await Run.find(buildRunFilter(filters)).lean();
  return computeRecoveryTimes(runs);
}

async function getInsights(filters = {}) {
  const [runs, jobs] = await Promise.all([
    Run.find(buildRunFilter(filters)).lean(),
    Job.find(buildJobFilter(filters)).lean(),
  ]);

  const flakyJobs = evaluateJobsFlakiness(jobs);
  const failingSteps = computeFailingSteps(jobs);
  const slowRuns = Array.from(flagSlowRuns(runs).values()).filter((r) => r.isSlow);
  const recovery = computeRecoveryTimes(runs);

  return generateInsights({ flakyJobs, failingSteps, slowRuns, recovery });
}

module.exports = {
  buildRunFilter,
  buildJobFilter,
  getSummaryStats,
  getRunsPerDay,
  getFailuresByWorkflow,
  getFlakyJobs,
  getFailingSteps,
  getSlowRuns,
  getRecoveryStats,
  getInsights,
};
