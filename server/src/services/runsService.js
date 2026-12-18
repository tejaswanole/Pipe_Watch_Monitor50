const Run = require('../models/Run');
const Job = require('../models/Job');
const ApiError = require('../utils/ApiError');
const { buildRunFilter } = require('./statsService');
const { flagSlowRuns } = require('./statsPure');

async function listRuns(filters = {}, { page = 1, limit = 20 } = {}) {
  const query = buildRunFilter(filters);
  const skip = (page - 1) * limit;

  const [items, total, workflowRuns] = await Promise.all([
    Run.find(query).sort({ startedAt: -1, createdAt: -1 }).skip(skip).limit(limit).lean(),
    Run.countDocuments(query),
    // Load matching runs for slowdown baseline calculation without pagination limits.
    Run.find(buildRunFilter({ repo: filters.repo, workflow: filters.workflow })).lean(),
  ]);

  const slowMap = flagSlowRuns(workflowRuns);
  const enrichedItems = items.map((run) => {
    const slowInfo = slowMap.get(run.githubRunId);
    return {
      ...run,
      isSlow: slowInfo ? slowInfo.isSlow : false,
      baselineMeanMs: slowInfo ? slowInfo.baselineMeanMs : null,
    };
  });

  return {
    items: enrichedItems,
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

async function getRunDetail(githubRunId) {
  const run = await Run.findOne({ githubRunId }).lean();
  if (!run) {
    throw new ApiError(404, `Run ${githubRunId} not found`);
  }

  const [jobs, workflowRuns] = await Promise.all([
    Job.find({ githubRunId }).sort({ startedAt: 1, githubJobId: 1 }).lean(),
    Run.find({ repoFullName: run.repoFullName, workflowName: run.workflowName }).lean(),
  ]);

  const slowInfo = flagSlowRuns(workflowRuns).get(run.githubRunId);

  return {
    run: {
      ...run,
      isSlow: slowInfo ? slowInfo.isSlow : false,
      baselineMeanMs: slowInfo ? slowInfo.baselineMeanMs : null,
    },
    jobs: jobs.map((job) => ({
      ...job,
      steps: (job.steps || []).slice().sort((a, b) => a.number - b.number),
    })),
  };
}

async function getAvailableFilters() {
  const [repos, branches, workflows] = await Promise.all([
    Run.distinct('repoFullName'),
    Run.distinct('branch'),
    Run.distinct('workflowName'),
  ]);

  return {
    repos: repos.sort(),
    branches: branches.sort(),
    workflows: workflows.sort(),
  };
}

module.exports = {
  listRuns,
  getRunDetail,
  getAvailableFilters,
};
