function formatDurationShort(ms) {
  if (!ms || ms < 1000) return `${ms || 0}ms`;
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const remSeconds = seconds % 60;
  return remSeconds > 0 ? `${minutes}m ${remSeconds}s` : `${minutes}m`;
}

/**
 * Generates rule-based plain-language insights from computed stats (no external AI APIs).
 */
function generateInsights({ flakyJobs = [], failingSteps = [], slowRuns = [], recovery = {} }) {
  const insights = [];

  for (const job of flakyJobs.filter((j) => j.isFlaky).slice(0, 3)) {
    const retryPart =
      job.rerunFlipCommits > 0
        ? ` and passed on retry across ${job.rerunFlipCommits} commit${job.rerunFlipCommits > 1 ? 's' : ''}`
        : '';
    insights.push({
      type: 'flaky_job',
      severity: 'warning',
      message: `${job.jobName} on ${job.branch} failed ${job.failCount} of its last ${job.recentExecutions} runs${retryPart} (flakiness score ${job.flakinessScore}), so it is likely flaky.`,
    });
  }

  if (failingSteps.length > 0) {
    const top = failingSteps[0];
    insights.push({
      type: 'failing_step',
      severity: 'error',
      message: `Step "${top.stepName}" in job "${top.jobName}" failed ${top.failureCount} time${top.failureCount > 1 ? 's' : ''} (${top.failureRate}% failure rate), making it the top failure hotspot.`,
    });
  }

  for (const slow of slowRuns.slice(0, 2)) {
    insights.push({
      type: 'slow_run',
      severity: 'warning',
      message: `Workflow "${slow.workflowName}" run #${slow.githubRunId} took ${formatDurationShort(slow.durationMs)}, well above its recent average of ${formatDurationShort(slow.baselineMeanMs)}.`,
    });
  }

  if (recovery.recoveries && recovery.recoveries.length > 0) {
    insights.push({
      type: 'recovery_time',
      severity: 'info',
      message: `Branches stay red for an average of ${formatDurationShort(recovery.avgRecoveryMs)} before the next green run (${recovery.recoveries.length} recovered incident${recovery.recoveries.length > 1 ? 's' : ''}).`,
    });
  }

  if (recovery.currentlyRed && recovery.currentlyRed.length > 0) {
    const branches = recovery.currentlyRed.map((b) => `${b.repoFullName}:${b.branch}`).join(', ');
    insights.push({
      type: 'currently_red',
      severity: 'error',
      message: `Currently red branch(es) awaiting a green run: ${branches}.`,
    });
  }

  return insights;
}

module.exports = {
  generateInsights,
  formatDurationShort,
};
