import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Check,
  Clock,
  Copy,
  GitBranch,
  Info,
  RefreshCw,
  Webhook,
  WifiOff,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import apiClient, { API_BASE_URL } from '../api/client';
import Layout from '../components/Layout';
import StatusBadge from '../components/StatusBadge';
import { formatDuration, formatRelativeTime, shortSha } from '../utils/formatters';

const INITIAL_FILTERS = {
  repo: '',
  branch: '',
  workflow: '',
  status: '',
  from: '',
  to: '',
};

export default function DashboardPage() {
  const navigate = useNavigate();

  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copiedSha, setCopiedSha] = useState('');
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  const [summary, setSummary] = useState(null);
  const [runsPerDay, setRunsPerDay] = useState([]);
  const [workflows, setWorkflows] = useState([]);
  const [flakyJobs, setFlakyJobs] = useState([]);
  const [failingSteps, setFailingSteps] = useState([]);
  const [insights, setInsights] = useState([]);
  const [runsPage, setRunsPage] = useState({ items: [], total: 0, page: 1, totalPages: 1 });

  const hasActiveFilters = Object.values(filters).some(Boolean);

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    setError('');

    const commonParams = {};
    if (filters.repo) commonParams.repo = filters.repo;
    if (filters.branch) commonParams.branch = filters.branch;
    if (filters.workflow) commonParams.workflow = filters.workflow;
    if (filters.from) commonParams.from = filters.from;
    if (filters.to) commonParams.to = filters.to;

    const runsParams = { ...commonParams, page, limit: 10 };
    if (filters.status) runsParams.status = filters.status;

    try {
      const [
        summaryRes,
        dailyRes,
        workflowsRes,
        flakyRes,
        stepsRes,
        insightsRes,
        runsRes,
      ] = await Promise.all([
        apiClient.get('/stats/summary', { params: commonParams }),
        apiClient.get('/stats/runs-per-day', { params: commonParams }),
        apiClient.get('/stats/workflows', { params: commonParams }),
        apiClient.get('/jobs/flaky', { params: commonParams }),
        apiClient.get('/steps/failing', { params: commonParams }),
        apiClient.get('/insights', { params: commonParams }),
        apiClient.get('/runs', { params: runsParams }),
      ]);

      setSummary(summaryRes.data);
      setRunsPerDay(dailyRes.data.items || []);
      setWorkflows(workflowsRes.data.items || []);
      setFlakyJobs(flakyRes.data.items || []);
      setFailingSteps(stepsRes.data.items || []);
      setInsights(insightsRes.data.items || []);
      setRunsPage(runsRes.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to reach PipeWatch API');
    } finally {
      setLoading(false);
    }
  }, [filters, page]);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  function updateFilter(key, value) {
    setPage(1);
    setFilters((prev) => ({ ...prev, [key]: value }));
  }

  function clearFilters() {
    setPage(1);
    setFilters(INITIAL_FILTERS);
  }

  function copySha(e, sha) {
    e.stopPropagation();
    navigator.clipboard?.writeText(sha);
    setCopiedSha(sha);
    setTimeout(() => setCopiedSha(''), 1500);
  }

  const webhookUrl = `${API_BASE_URL.replace(/\/api\/?$/, '')}/api/webhooks/github`;

  function copyWebhookUrl() {
    navigator.clipboard?.writeText(webhookUrl);
    setCopiedWebhook(true);
    setTimeout(() => setCopiedWebhook(false), 1800);
  }

  const available = summary?.availableFilters || { repos: [], branches: [], workflows: [] };

  const topbarLeft = (
    <div className="filter-bar">
      <select
        aria-label="Filter by repository"
        className="control mono"
        value={filters.repo}
        onChange={(e) => updateFilter('repo', e.target.value)}
      >
        <option value="">All repositories</option>
        {available.repos.map((r) => (
          <option key={r} value={r}>
            {r}
          </option>
        ))}
      </select>

      <select
        aria-label="Filter by branch"
        className="control"
        value={filters.branch}
        onChange={(e) => updateFilter('branch', e.target.value)}
      >
        <option value="">All branches</option>
        {available.branches.map((b) => (
          <option key={b} value={b}>
            {b}
          </option>
        ))}
      </select>

      <input
        type="date"
        aria-label="From date"
        className="control"
        value={filters.from}
        onChange={(e) => updateFilter('from', e.target.value)}
        title="From date"
      />
      <input
        type="date"
        aria-label="To date"
        className="control"
        value={filters.to}
        onChange={(e) => updateFilter('to', e.target.value)}
        title="To date"
      />
    </div>
  );

  const isEmptyDatabase = !loading && !error && summary?.totalRuns === 0 && !hasActiveFilters;

  return (
    <Layout flakyCount={summary?.flakyJobCount || 0} topbarLeft={topbarLeft}>
      {error && (
        <div className="alert-banner" role="alert">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <WifiOff size={16} className="text-failure" aria-hidden="true" />
            <div>
              <div className="text-failure" style={{ fontWeight: 500 }}>
                {error}
              </div>
              <div className="text-sm muted">
                Verify the backend server and MongoDB container are running.
              </div>
            </div>
          </div>
          <button type="button" className="btn btn-sm" onClick={fetchDashboard}>
            <RefreshCw size={14} aria-hidden="true" />
            Retry
          </button>
        </div>
      )}

      {loading && !summary ? (
        <div className="section-stack" style={{ gap: 16 }}>
          <div className="metrics-grid">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="card metric-card">
                <div className="skeleton" style={{ height: 14, width: 90 }} />
                <div className="skeleton" style={{ height: 32, width: 80 }} />
              </div>
            ))}
          </div>
          <div className="grid-2">
            <div className="card">
              <div className="skeleton" style={{ height: 220, width: '100%' }} />
            </div>
            <div className="card">
              <div className="skeleton" style={{ height: 220, width: '100%' }} />
            </div>
          </div>
        </div>
      ) : isEmptyDatabase ? (
        <section className="empty-card">
          <div className="empty-icon-wrap">
            <Webhook size={24} aria-hidden="true" />
          </div>
          <div>
            <h1 className="page-title" style={{ fontSize: 20, lineHeight: '28px' }}>
              No pipeline data yet
            </h1>
            <p className="muted" style={{ maxWidth: 460, margin: '6px auto 0' }}>
              Connect your GitHub repository webhook or run the seed script to populate workflow
              runs, step failures, and flaky job metrics.
            </p>
          </div>
          <ol className="empty-steps">
            <li>1. Copy your PipeWatch webhook endpoint below.</li>
            <li>2. Open GitHub Repo Settings → Webhooks → Add webhook.</li>
            <li>
              3. Select <span className="mono">Workflow runs</span> and{' '}
              <span className="mono">Workflow jobs</span> events.
            </li>
          </ol>
          <div className="webhook-copy-row">
            <code className="webhook-code mono">{webhookUrl}</code>
            <button type="button" className="btn btn-primary" onClick={copyWebhookUrl}>
              {copiedWebhook ? <Check size={16} /> : <Copy size={16} />}
              {copiedWebhook ? 'Copied' : 'Copy webhook URL'}
            </button>
          </div>
        </section>
      ) : (
        <>
          <div className="page-header">
            <div>
              <h1 className="page-title">Pipeline health</h1>
              <p className="page-subtitle">
                Overview of workflow reliability, build duration, and flaky jobs
                {filters.repo ? ` for ${filters.repo}` : ''}.
              </p>
            </div>
            <div className="filter-bar">
              <select
                aria-label="Filter by workflow"
                className="control"
                value={filters.workflow}
                onChange={(e) => updateFilter('workflow', e.target.value)}
              >
                <option value="">Workflow: All</option>
                {available.workflows.map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by status"
                className="control"
                value={filters.status}
                onChange={(e) => updateFilter('status', e.target.value)}
              >
                <option value="">Status: All</option>
                <option value="completed">Completed</option>
                <option value="in_progress">Running</option>
                <option value="queued">Queued</option>
              </select>

              {hasActiveFilters && (
                <button type="button" className="btn btn-sm" onClick={clearFilters}>
                  Clear filters
                </button>
              )}
            </div>
          </div>

          {/* Summary Cards */}
          <section className="metrics-grid" aria-label="Key metrics">
            <article className="card metric-card">
              <div className="metric-top">
                <span>Success rate</span>
                <span className="text-success tabular">
                  {summary?.passedRuns || 0} passed
                </span>
              </div>
              <div className="metric-bottom">
                <span className="metric-value tabular">{summary?.successRate ?? 0}%</span>
                <span className="text-sm muted tabular">{summary?.failedRuns || 0} failed</span>
              </div>
            </article>

            <article className="card metric-card">
              <div className="metric-top">
                <span>Avg duration</span>
                <span className="text-running tabular">Completed</span>
              </div>
              <div className="metric-bottom">
                <span className="metric-value tabular">
                  {formatDuration(summary?.avgDurationMs)}
                </span>
                <span className="text-sm muted tabular">
                  Recovery {formatDuration(summary?.avgRecoveryMs)}
                </span>
              </div>
            </article>

            <article className="card metric-card">
              <div className="metric-top">
                <span>Total runs</span>
                <span className="muted tabular">{summary?.completedRuns || 0} finished</span>
              </div>
              <div className="metric-bottom">
                <span className="metric-value tabular">{summary?.totalRuns ?? 0}</span>
                <span className="text-sm muted tabular">{available.workflows.length} workflows</span>
              </div>
            </article>

            <article className="card metric-card">
              <div className="metric-top">
                <span>Flaky jobs</span>
                <span className="text-warning tabular">
                  {(summary?.flakyJobCount || 0) > 0 ? 'Needs attention' : 'Stable'}
                </span>
              </div>
              <div className="metric-bottom">
                <span className="metric-value tabular">{summary?.flakyJobCount ?? 0}</span>
                <span className="text-sm muted">Detected</span>
              </div>
            </article>
          </section>

          {/* Charts */}
          <section className="grid-2" aria-label="Pipeline charts">
            <article className="card">
              <div className="card-header">
                <h2 className="card-title">Runs per day</h2>
                <span className="text-sm muted">Passed vs Failed</span>
              </div>
              {runsPerDay.length === 0 ? (
                <p className="muted">No run history matches these filters.</p>
              ) : (
                <div style={{ width: '100%', height: 220 }}>
                  <ResponsiveContainer>
                    <BarChart data={runsPerDay}>
                      <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="date" stroke="var(--muted)" fontSize={12} />
                      <YAxis allowDecimals={false} stroke="var(--muted)" fontSize={12} />
                      <Tooltip
                        contentStyle={{
                          background: 'var(--surface)',
                          border: '1px solid var(--border)',
                          borderRadius: 6,
                          color: 'var(--text)',
                        }}
                      />
                      <Bar dataKey="passed" name="Passed" stackId="a" fill="var(--success)" />
                      <Bar
                        dataKey="failed"
                        name="Failed"
                        stackId="a"
                        fill="var(--failure)"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </article>

            <article className="card">
              <div className="card-header">
                <h2 className="card-title">Failures by workflow</h2>
                <span className="text-sm muted">Failure count</span>
              </div>
              {workflows.length === 0 ? (
                <p className="muted">No workflow runs match these filters.</p>
              ) : (
                <div style={{ width: '100%', height: 220 }}>
                  <ResponsiveContainer>
                    <BarChart data={workflows} layout="vertical" margin={{ left: 10, right: 16 }}>
                      <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" horizontal={false} />
                      <XAxis type="number" allowDecimals={false} stroke="var(--muted)" fontSize={12} />
                      <YAxis
                        type="category"
                        dataKey="workflowName"
                        width={130}
                        stroke="var(--muted)"
                        fontSize={12}
                      />
                      <Tooltip
                        contentStyle={{
                          background: 'var(--surface)',
                          border: '1px solid var(--border)',
                          borderRadius: 6,
                          color: 'var(--text)',
                        }}
                      />
                      <Bar
                        dataKey="failed"
                        name="Failures"
                        fill="var(--failure)"
                        radius={[0, 4, 4, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </article>
          </section>

          {/* Insights Panel */}
          <section id="insights" className="section-stack" aria-label="Pipeline insights">
            <h2 className="card-title">What to fix first</h2>
            {insights.length === 0 ? (
              <div className="card muted">No anomalies or failure patterns detected right now.</div>
            ) : (
              insights.map((item, idx) => (
                <article key={`${item.type}-${idx}`} className="insight-card">
                  <div className="insight-body">
                    {item.severity === 'error' ? (
                      <XCircle size={16} className="text-failure" style={{ marginTop: 2, flexShrink: 0 }} />
                    ) : item.severity === 'warning' ? (
                      item.type === 'slow_run' ? (
                        <Clock size={16} className="text-running" style={{ marginTop: 2, flexShrink: 0 }} />
                      ) : (
                        <AlertTriangle size={16} className="text-warning" style={{ marginTop: 2, flexShrink: 0 }} />
                      )
                    ) : (
                      <Info size={16} className="text-running" style={{ marginTop: 2, flexShrink: 0 }} />
                    )}
                    <span>{item.message}</span>
                  </div>
                </article>
              ))
            )}
          </section>

          {/* Flaky Jobs & Most Failing Steps */}
          <section id="flaky-jobs" className="grid-2" aria-label="Flaky jobs and failing steps">
            <div className="card-flush">
              <div className="table-head-bar">
                <h2 className="card-title">Flaky jobs</h2>
                <span className="text-sm muted tabular">{flakyJobs.length} flagged</span>
              </div>
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Job</th>
                      <th>Score</th>
                      <th className="text-right">Runs</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {flakyJobs.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="muted">
                          No flaky jobs detected for these filters.
                        </td>
                      </tr>
                    ) : (
                      flakyJobs.map((job) => (
                        <tr key={`${job.repoFullName}-${job.branch}-${job.jobName}`}>
                          <td>
                            <div className="mono">{job.jobName}</div>
                            <div className="text-sm muted">{job.branch}</div>
                          </td>
                          <td>
                            <div className="score-bar-wrap">
                              <div className="score-track">
                                <div
                                  className="score-fill"
                                  style={{
                                    width: `${Math.min(100, job.flakinessScore)}%`,
                                    background:
                                      job.flakinessScore >= 60 ? 'var(--failure)' : 'var(--warning)',
                                  }}
                                />
                              </div>
                              <span className="mono tabular text-sm">{job.flakinessScore}</span>
                            </div>
                          </td>
                          <td className="text-right mono tabular">{job.recentExecutions}</td>
                          <td>
                            <StatusBadge variant="flaky" />
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="card-flush">
              <div className="table-head-bar">
                <h2 className="card-title">Most failing steps</h2>
                <span className="text-sm muted">By failure count</span>
              </div>
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Step</th>
                      <th>Job</th>
                      <th className="text-right">Failures</th>
                      <th className="text-right">Rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {failingSteps.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="muted">
                          No failed steps recorded for these filters.
                        </td>
                      </tr>
                    ) : (
                      failingSteps.slice(0, 8).map((step, idx) => (
                        <tr key={`${step.jobName}-${step.stepName}`}>
                          <td className="mono muted tabular">{idx + 1}</td>
                          <td>{step.stepName}</td>
                          <td className="mono text-sm muted">{step.jobName}</td>
                          <td className="text-right mono text-failure tabular">{step.failureCount}</td>
                          <td className="text-right mono tabular">{step.failureRate}%</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          {/* Recent Runs Table */}
          <section id="recent-runs" className="card-flush" aria-label="Recent runs">
            <div className="table-head-bar">
              <h2 className="card-title">Recent runs</h2>
              <span className="text-sm muted tabular">{runsPage.total} total runs</span>
            </div>
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Status</th>
                    <th>Workflow</th>
                    <th>Branch</th>
                    <th>Commit</th>
                    <th>Attempt</th>
                    <th className="text-right">Duration</th>
                    <th className="text-right">Started</th>
                  </tr>
                </thead>
                <tbody>
                  {runsPage.items.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="muted">
                        No workflow runs match the current filters.
                      </td>
                    </tr>
                  ) : (
                    runsPage.items.map((run) => (
                      <tr
                        key={run.githubRunId}
                        className="row-clickable"
                        onClick={() => navigate(`/runs/${run.githubRunId}`)}
                      >
                        <td>
                          <StatusBadge status={run.status} conclusion={run.conclusion} />
                        </td>
                        <td style={{ fontWeight: 500 }}>
                          <div>{run.workflowName}</div>
                          <div className="text-sm muted mono">#{run.githubRunId}</div>
                        </td>
                        <td>
                          <span className="chip mono">
                            <GitBranch size={12} aria-hidden="true" />
                            {run.branch}
                          </span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="chip chip-btn mono"
                            onClick={(e) => copySha(e, run.commitSha)}
                            title="Copy commit SHA"
                          >
                            {shortSha(run.commitSha)}
                            {copiedSha === run.commitSha ? <Check size={12} /> : <Copy size={12} />}
                          </button>
                        </td>
                        <td className="mono text-sm muted tabular">#{run.runAttempt || 1}</td>
                        <td className="text-right">
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            {run.isSlow && <StatusBadge variant="slow" />}
                            <span className="mono tabular">{formatDuration(run.durationMs)}</span>
                          </span>
                        </td>
                        <td className="text-right mono text-sm muted tabular">
                          {formatRelativeTime(run.startedAt || run.createdAt)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="table-footer">
              <span className="text-sm muted tabular">
                Page {runsPage.page} of {runsPage.totalPages} ({runsPage.total} runs)
              </span>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={page >= runsPage.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </button>
              </div>
            </div>
          </section>
        </>
      )}
    </Layout>
  );
}
