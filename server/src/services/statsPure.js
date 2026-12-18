const PASS_CONCLUSIONS = new Set(['success']);
const FAIL_CONCLUSIONS = new Set(['failure', 'timed_out', 'action_required']);

function roundTo(value, decimals = 1) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function getRunTimestamp(run) {
  return new Date(run.startedAt || run.completedAt || run.createdAt || 0);
}

function getJobTimestamp(job) {
  return new Date(job.startedAt || job.completedAt || job.createdAt || 0);
}

/**
 * Computes overall summary metrics from a list of Run documents.
 */
function computeSummaryStats(runs) {
  const totalRuns = runs.length;
  let completedRuns = 0;
  let passedRuns = 0;
  let failedRuns = 0;
  let durationSum = 0;
  let durationCount = 0;

  for (const run of runs) {
    if (run.status === 'completed') completedRuns += 1;
    if (PASS_CONCLUSIONS.has(run.conclusion)) passedRuns += 1;
    else if (FAIL_CONCLUSIONS.has(run.conclusion)) failedRuns += 1;

    if (typeof run.durationMs === 'number' && run.durationMs >= 0) {
      durationSum += run.durationMs;
      durationCount += 1;
    }
  }

  const decidedRuns = passedRuns + failedRuns;
  const successRate = decidedRuns > 0 ? roundTo((passedRuns / decidedRuns) * 100, 1) : 0;
  const avgDurationMs = durationCount > 0 ? Math.round(durationSum / durationCount) : 0;

  return {
    totalRuns,
    completedRuns,
    passedRuns,
    failedRuns,
    successRate,
    avgDurationMs,
  };
}

/**
 * Groups runs into UTC YYYY-MM-DD buckets sorted chronologically.
 */
function computeRunsPerDay(runs) {
  const byDay = new Map();

  for (const run of runs) {
    const ts = getRunTimestamp(run);
    if (Number.isNaN(ts.getTime()) || ts.getTime() === 0) continue;

    const date = ts.toISOString().slice(0, 10);
    if (!byDay.has(date)) {
      byDay.set(date, {
        date,
        total: 0,
        passed: 0,
        failed: 0,
        durationSum: 0,
        durationCount: 0,
      });
    }

    const bucket = byDay.get(date);
    bucket.total += 1;
    if (PASS_CONCLUSIONS.has(run.conclusion)) bucket.passed += 1;
    else if (FAIL_CONCLUSIONS.has(run.conclusion)) bucket.failed += 1;

    if (typeof run.durationMs === 'number' && run.durationMs >= 0) {
      bucket.durationSum += run.durationMs;
      bucket.durationCount += 1;
    }
  }

  return Array.from(byDay.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((b) => ({
      date: b.date,
      total: b.total,
      passed: b.passed,
      failed: b.failed,
      avgDurationMs: b.durationCount > 0 ? Math.round(b.durationSum / b.durationCount) : 0,
    }));
}

/**
 * Aggregates run outcomes and failure rates grouped by workflowName.
 */
function computeFailuresByWorkflow(runs) {
  const byWorkflow = new Map();

  for (const run of runs) {
    const key = run.workflowName || 'unknown';
    if (!byWorkflow.has(key)) {
      byWorkflow.set(key, {
        workflowName: key,
        total: 0,
        passed: 0,
        failed: 0,
        durationSum: 0,
        durationCount: 0,
      });
    }

    const item = byWorkflow.get(key);
    item.total += 1;
    if (PASS_CONCLUSIONS.has(run.conclusion)) item.passed += 1;
    else if (FAIL_CONCLUSIONS.has(run.conclusion)) item.failed += 1;

    if (typeof run.durationMs === 'number' && run.durationMs >= 0) {
      item.durationSum += run.durationMs;
      item.durationCount += 1;
    }
  }

  return Array.from(byWorkflow.values())
    .map((w) => {
      const decided = w.passed + w.failed;
      return {
        workflowName: w.workflowName,
        total: w.total,
        passed: w.passed,
        failed: w.failed,
        failureRate: decided > 0 ? roundTo((w.failed / decided) * 100, 1) : 0,
        avgDurationMs: w.durationCount > 0 ? Math.round(w.durationSum / w.durationCount) : 0,
      };
    })
    .sort((a, b) => b.failed - a.failed || b.failureRate - a.failureRate);
}

/**
 * Computes flakiness score (0-100) from up to the last 20 binary pass/fail outcomes:
 * flips (pass <-> fail transitions) / (n - 1) * 100.
 */
function computeFlakinessScore(conclusions) {
  const window = conclusions.slice(-20);
  const n = window.length;
  if (n < 2) return 0;

  let flips = 0;
  for (let i = 1; i < n; i += 1) {
    const prevPass = PASS_CONCLUSIONS.has(window[i - 1]);
    const currPass = PASS_CONCLUSIONS.has(window[i]);
    if (prevPass !== currPass) flips += 1;
  }

  return Math.round((flips / (n - 1)) * 100);
}

/**
 * Evaluates jobs per (repoFullName, branch, jobName) and flags a job flaky if:
 * (a) same repo + job name + commitSha has both a failure and a success (re-run evidence), OR
 * (b) flakinessScore >= 40 with at least 5 completed executions.
 */
function evaluateJobsFlakiness(jobs) {
  // Track rule (a) across (repoFullName, jobName, commitSha) regardless of branch label.
  const commitOutcomes = new Map();
  const branchGroups = new Map();

  for (const job of jobs) {
    const isPass = PASS_CONCLUSIONS.has(job.conclusion);
    const isFail = FAIL_CONCLUSIONS.has(job.conclusion);
    if (job.status !== 'completed' || (!isPass && !isFail)) continue;

    if (job.commitSha) {
      const commitKey = `${job.repoFullName}::${job.name}::${job.commitSha}`;
      if (!commitOutcomes.has(commitKey)) {
        commitOutcomes.set(commitKey, { hasPass: false, hasFail: false });
      }
      const entry = commitOutcomes.get(commitKey);
      if (isPass) entry.hasPass = true;
      if (isFail) entry.hasFail = true;
    }

    const branch = job.branch || 'unknown';
    const groupKey = `${job.repoFullName}::${branch}::${job.name}`;
    if (!branchGroups.has(groupKey)) {
      branchGroups.set(groupKey, {
        repoFullName: job.repoFullName,
        branch,
        jobName: job.name,
        executions: [],
      });
    }
    branchGroups.get(groupKey).executions.push(job);
  }

  const results = [];

  for (const group of branchGroups.values()) {
    const sorted = group.executions
      .slice()
      .sort((a, b) => getJobTimestamp(a) - getJobTimestamp(b));

    const recent = sorted.slice(-20);
    const recentConclusions = recent.map((j) =>
      PASS_CONCLUSIONS.has(j.conclusion) ? 'success' : 'failure'
    );

    const flakinessScore = computeFlakinessScore(recentConclusions);
    const passCount = recentConclusions.filter((c) => c === 'success').length;
    const failCount = recentConclusions.length - passCount;

    // Count unique commits in this group that had both pass and fail (re-run flip).
    const flippedCommits = new Set();
    for (const j of sorted) {
      if (!j.commitSha) continue;
      const commitKey = `${j.repoFullName}::${j.name}::${j.commitSha}`;
      const outcome = commitOutcomes.get(commitKey);
      if (outcome && outcome.hasPass && outcome.hasFail) {
        flippedCommits.add(j.commitSha);
      }
    }

    const hasRerunEvidence = flippedCommits.size > 0;
    const hasAlternatingScore = recent.length >= 5 && flakinessScore >= 40;
    const isFlaky = hasRerunEvidence || hasAlternatingScore;

    const reasons = [];
    if (hasRerunEvidence) {
      reasons.push(`passed and failed on same commit (${flippedCommits.size} commit(s))`);
    }
    if (hasAlternatingScore) {
      reasons.push(`flakiness score ${flakinessScore} across ${recent.length} runs`);
    }

    results.push({
      repoFullName: group.repoFullName,
      branch: group.branch,
      jobName: group.jobName,
      totalExecutions: sorted.length,
      recentExecutions: recent.length,
      passCount,
      failCount,
      flakinessScore,
      rerunFlipCommits: flippedCommits.size,
      recentOutcomes: recentConclusions,
      isFlaky,
      reasons,
    });
  }

  return results.sort(
    (a, b) =>
      Number(b.isFlaky) - Number(a.isFlaky) ||
      b.flakinessScore - a.flakinessScore ||
      b.failCount - a.failCount
  );
}

/**
 * Aggregates failed steps across jobs and returns ranking sorted by failureCount.
 */
function computeFailingSteps(jobs) {
  const stepStats = new Map();

  for (const job of jobs) {
    for (const step of job.steps || []) {
      const isPass = PASS_CONCLUSIONS.has(step.conclusion);
      const isFail = FAIL_CONCLUSIONS.has(step.conclusion);
      if (!isPass && !isFail) continue;

      const key = `${job.name}::${step.name}`;
      if (!stepStats.has(key)) {
        stepStats.set(key, {
          jobName: job.name,
          stepName: step.name,
          failureCount: 0,
          totalCount: 0,
        });
      }

      const entry = stepStats.get(key);
      entry.totalCount += 1;
      if (isFail) entry.failureCount += 1;
    }
  }

  return Array.from(stepStats.values())
    .filter((s) => s.failureCount > 0)
    .map((s) => ({
      jobName: s.jobName,
      stepName: s.stepName,
      failureCount: s.failureCount,
      totalRuns: s.totalCount,
      failureRate: roundTo((s.failureCount / s.totalCount) * 100, 1),
    }))
    .sort((a, b) => b.failureCount - a.failureCount || b.failureRate - a.failureRate);
}

function computeMeanAndStdDev(values) {
  const n = values.length;
  if (n === 0) return { mean: 0, stdDev: 0 };

  const mean = values.reduce((sum, v) => sum + v, 0) / n;
  const variance = values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / n;
  return { mean, stdDev: Math.sqrt(variance) };
}

/**
 * Flags runs whose durationMs > mean + 2 * stddev of the previous up to 20 completed
 * runs of the same workflow (requires at least 5 prior samples).
 */
function flagSlowRuns(runs) {
  const byWorkflow = new Map();

  for (const run of runs) {
    const key = `${run.repoFullName}::${run.workflowName}`;
    if (!byWorkflow.has(key)) byWorkflow.set(key, []);
    byWorkflow.get(key).push(run);
  }

  const slowByRunId = new Map();

  for (const group of byWorkflow.values()) {
    const sorted = group.slice().sort((a, b) => getRunTimestamp(a) - getRunTimestamp(b));
    const historyDurations = [];

    for (const run of sorted) {
      if (typeof run.durationMs !== 'number' || run.durationMs < 0) continue;

      const window = historyDurations.slice(-20);
      let isSlow = false;
      let baselineMeanMs = null;
      let baselineStdDevMs = null;
      let thresholdMs = null;

      if (window.length >= 5) {
        const { mean, stdDev } = computeMeanAndStdDev(window);
        baselineMeanMs = Math.round(mean);
        baselineStdDevMs = Math.round(stdDev);
        thresholdMs = Math.round(mean + 2 * stdDev);
        if (run.durationMs > mean + 2 * stdDev) {
          isSlow = true;
        }
      }

      slowByRunId.set(run.githubRunId, {
        githubRunId: run.githubRunId,
        repoFullName: run.repoFullName,
        workflowName: run.workflowName,
        branch: run.branch,
        durationMs: run.durationMs,
        startedAt: run.startedAt,
        isSlow,
        baselineMeanMs,
        baselineStdDevMs,
        thresholdMs,
        sampleSize: window.length,
      });

      historyDurations.push(run.durationMs);
    }
  }

  return slowByRunId;
}

/**
 * Computes how long each branch stayed red before its next green run.
 */
function computeRecoveryTimes(runs) {
  const byBranch = new Map();

  for (const run of runs) {
    const isPass = PASS_CONCLUSIONS.has(run.conclusion);
    const isFail = FAIL_CONCLUSIONS.has(run.conclusion);
    if (run.status !== 'completed' || (!isPass && !isFail)) continue;

    const key = `${run.repoFullName}::${run.branch}`;
    if (!byBranch.has(key)) {
      byBranch.set(key, {
        repoFullName: run.repoFullName,
        branch: run.branch,
        runs: [],
      });
    }
    byBranch.get(key).runs.push(run);
  }

  const recoveries = [];
  const currentlyRed = [];

  for (const group of byBranch.values()) {
    const sorted = group.runs
      .slice()
      .sort(
        (a, b) =>
          new Date(a.completedAt || a.startedAt || 0) -
          new Date(b.completedAt || b.startedAt || 0)
      );

    let redStartRun = null;

    for (const run of sorted) {
      if (FAIL_CONCLUSIONS.has(run.conclusion)) {
        if (!redStartRun) redStartRun = run;
      } else if (PASS_CONCLUSIONS.has(run.conclusion) && redStartRun) {
        const failedAt = new Date(redStartRun.completedAt || redStartRun.startedAt);
        const recoveredAt = new Date(run.completedAt || run.startedAt);
        const recoveryMs = Math.max(0, recoveredAt.getTime() - failedAt.getTime());

        recoveries.push({
          repoFullName: group.repoFullName,
          branch: group.branch,
          failedRunId: redStartRun.githubRunId,
          recoveredRunId: run.githubRunId,
          failedAt,
          recoveredAt,
          recoveryMs,
        });
        redStartRun = null;
      }
    }

    if (redStartRun) {
      currentlyRed.push({
        repoFullName: group.repoFullName,
        branch: group.branch,
        failedRunId: redStartRun.githubRunId,
        failedAt: new Date(redStartRun.completedAt || redStartRun.startedAt),
      });
    }
  }

  const avgRecoveryMs =
    recoveries.length > 0
      ? Math.round(recoveries.reduce((sum, r) => sum + r.recoveryMs, 0) / recoveries.length)
      : 0;

  return {
    recoveries,
    avgRecoveryMs,
    currentlyRed,
  };
}

module.exports = {
  PASS_CONCLUSIONS,
  FAIL_CONCLUSIONS,
  computeSummaryStats,
  computeRunsPerDay,
  computeFailuresByWorkflow,
  computeFlakinessScore,
  evaluateJobsFlakiness,
  computeFailingSteps,
  computeMeanAndStdDev,
  flagSlowRuns,
  computeRecoveryTimes,
};
