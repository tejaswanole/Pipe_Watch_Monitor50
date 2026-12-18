const {
  statsFilterQuerySchema,
  runsQuerySchema,
  runIdParamSchema,
} = require('../utils/apiSchemas');
const statsService = require('../services/statsService');
const runsService = require('../services/runsService');

async function getSummary(req, res) {
  const filters = statsFilterQuerySchema.parse(req.query);
  const [summary, availableFilters] = await Promise.all([
    statsService.getSummaryStats(filters),
    runsService.getAvailableFilters(),
  ]);

  return res.status(200).json({
    ...summary,
    availableFilters,
  });
}

async function getRunsPerDay(req, res) {
  const filters = statsFilterQuerySchema.parse(req.query);
  const items = await statsService.getRunsPerDay(filters);
  return res.status(200).json({ items });
}

async function getWorkflowStats(req, res) {
  const filters = statsFilterQuerySchema.parse(req.query);
  const items = await statsService.getFailuresByWorkflow(filters);
  return res.status(200).json({ items });
}

async function getFlakyJobs(req, res) {
  const filters = statsFilterQuerySchema.parse(req.query);
  const items = await statsService.getFlakyJobs(filters);
  return res.status(200).json({ items });
}

async function getFailingSteps(req, res) {
  const filters = statsFilterQuerySchema.parse(req.query);
  const items = await statsService.getFailingSteps(filters);
  return res.status(200).json({ items });
}

async function getRuns(req, res) {
  const { page, limit, ...filters } = runsQuerySchema.parse(req.query);
  const result = await runsService.listRuns(filters, { page, limit });
  return res.status(200).json(result);
}

async function getRunById(req, res) {
  const { githubRunId } = runIdParamSchema.parse(req.params);
  const detail = await runsService.getRunDetail(githubRunId);
  return res.status(200).json(detail);
}

async function getInsights(req, res) {
  const filters = statsFilterQuerySchema.parse(req.query);
  const items = await statsService.getInsights(filters);
  return res.status(200).json({ items });
}

module.exports = {
  getSummary,
  getRunsPerDay,
  getWorkflowStats,
  getFlakyJobs,
  getFailingSteps,
  getRuns,
  getRunById,
  getInsights,
};
