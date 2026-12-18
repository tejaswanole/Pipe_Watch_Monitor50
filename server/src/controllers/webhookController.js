const ApiError = require('../utils/ApiError');
const {
  workflowRunPayloadSchema,
  workflowJobPayloadSchema,
} = require('../utils/webhookSchemas');
const {
  processWorkflowRun,
  processWorkflowJob,
} = require('../services/webhookService');

async function handleGithubWebhook(req, res) {
  const event = req.get('x-github-event');
  if (!event) {
    throw new ApiError(400, 'Missing X-GitHub-Event header');
  }

  if (event === 'ping') {
    return res.status(200).json({ ok: true, event: 'ping' });
  }

  if (event === 'workflow_run') {
    const parsed = workflowRunPayloadSchema.parse(req.body);
    const run = await processWorkflowRun(parsed);
    return res.status(200).json({
      ok: true,
      event: 'workflow_run',
      runId: run._id,
      githubRunId: run.githubRunId,
    });
  }

  if (event === 'workflow_job') {
    const parsed = workflowJobPayloadSchema.parse(req.body);
    const job = await processWorkflowJob(parsed);
    return res.status(200).json({
      ok: true,
      event: 'workflow_job',
      jobId: job._id,
      githubJobId: job.githubJobId,
    });
  }

  return res.status(202).json({ ok: true, ignored: true, event });
}

module.exports = { handleGithubWebhook };
