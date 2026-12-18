const {
  computeFlakinessScore,
  evaluateJobsFlakiness,
  flagSlowRuns,
} = require('../src/services/statsPure');

describe('statsPure analytics', () => {
  test('computes flakiness score (0-100) from pass/fail flips over up to 20 outcomes', () => {
    expect(computeFlakinessScore(['success'])).toBe(0);
    expect(
      computeFlakinessScore(['success', 'failure', 'success', 'failure', 'success'])
    ).toBe(100);
    expect(
      computeFlakinessScore(['success', 'success', 'failure', 'success', 'success'])
    ).toBe(50);
    expect(
      computeFlakinessScore(['success', 'success', 'success', 'failure', 'failure'])
    ).toBe(25);
  });

  test('flags flaky job under rule (a) when same repo + job + commitSha both failed and passed', () => {
    const jobs = [
      {
        repoFullName: 'tejas/demo',
        branch: 'main',
        name: 'flaky-integration',
        commitSha: 'commit-1',
        status: 'completed',
        conclusion: 'failure',
        startedAt: '2026-12-18T10:00:00Z',
      },
      {
        repoFullName: 'tejas/demo',
        branch: 'main',
        name: 'flaky-integration',
        commitSha: 'commit-1',
        status: 'completed',
        conclusion: 'success',
        startedAt: '2026-12-18T10:05:00Z',
      },
    ];

    const result = evaluateJobsFlakiness(jobs);
    expect(result).toHaveLength(1);
    expect(result[0].isFlaky).toBe(true);
    expect(result[0].rerunFlipCommits).toBe(1);
  });

  test('flags flaky job under rule (b) when flakiness score >= 40 with at least 5 executions', () => {
    const outcomes = ['success', 'failure', 'success', 'failure', 'success'];
    const jobs = outcomes.map((conclusion, idx) => ({
      repoFullName: 'tejas/demo',
      branch: 'main',
      name: 'e2e-suite',
      commitSha: `commit-${idx}`,
      status: 'completed',
      conclusion,
      startedAt: new Date(Date.UTC(2026, 11, 18, 10, idx)).toISOString(),
    }));

    const result = evaluateJobsFlakiness(jobs);
    expect(result[0].flakinessScore).toBe(100);
    expect(result[0].isFlaky).toBe(true);
  });

  test('does not flag job as flaky when score < 40 and no same-commit re-run flip', () => {
    const outcomes = ['success', 'success', 'success', 'failure', 'failure'];
    const jobs = outcomes.map((conclusion, idx) => ({
      repoFullName: 'tejas/demo',
      branch: 'main',
      name: 'lint',
      commitSha: `commit-${idx}`,
      status: 'completed',
      conclusion,
      startedAt: new Date(Date.UTC(2026, 11, 18, 10, idx)).toISOString(),
    }));

    const result = evaluateJobsFlakiness(jobs);
    expect(result[0].flakinessScore).toBe(25);
    expect(result[0].isFlaky).toBe(false);
  });

  test('flags run as slow when durationMs > mean + 2 * stddev of previous >= 5 runs', () => {
    const baseDurations = [1000, 1050, 950, 1020, 980, 4500];
    const runs = baseDurations.map((durationMs, idx) => ({
      githubRunId: idx + 1,
      repoFullName: 'tejas/demo',
      workflowName: 'Demo CI',
      branch: 'main',
      durationMs,
      startedAt: new Date(Date.UTC(2026, 11, 18, 10, idx)).toISOString(),
    }));

    const slowMap = flagSlowRuns(runs);
    expect(slowMap.get(5).isSlow).toBe(false);
    expect(slowMap.get(6).isSlow).toBe(true);
    expect(slowMap.get(6).baselineMeanMs).toBe(1000);
  });

  test('does not flag run as slow when fewer than 5 prior runs exist', () => {
    const runs = [1000, 1000, 1000, 1000, 9000].map((durationMs, idx) => ({
      githubRunId: idx + 1,
      repoFullName: 'tejas/demo',
      workflowName: 'Demo CI',
      branch: 'main',
      durationMs,
      startedAt: new Date(Date.UTC(2026, 11, 18, 10, idx)).toISOString(),
    }));

    const slowMap = flagSlowRuns(runs);
    expect(slowMap.get(5).isSlow).toBe(false);
  });
});
