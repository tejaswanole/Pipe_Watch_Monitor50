const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const apiController = require('../controllers/apiController');

const router = express.Router();

router.get('/stats/summary', asyncHandler(apiController.getSummary));
router.get('/stats/runs-per-day', asyncHandler(apiController.getRunsPerDay));
router.get('/stats/workflows', asyncHandler(apiController.getWorkflowStats));
router.get('/jobs/flaky', asyncHandler(apiController.getFlakyJobs));
router.get('/steps/failing', asyncHandler(apiController.getFailingSteps));
router.get('/runs', asyncHandler(apiController.getRuns));
router.get('/runs/:githubRunId', asyncHandler(apiController.getRunById));
router.get('/insights', asyncHandler(apiController.getInsights));

module.exports = router;
