import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Copy, GitBranch, RefreshCw } from 'lucide-react';
import apiClient from '../api/client';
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

export default function RunsPage() {
  const navigate = useNavigate();
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copiedSha, setCopiedSha] = useState('');
  const [available, setAvailable] = useState({ repos: [], branches: [], workflows: [] });
  const [flakyCount, setFlakyCount] = useState(0);
  const [runsPage, setRunsPage] = useState({ items: [], total: 0, page: 1, totalPages: 1 });

  const hasActiveFilters = Object.values(filters).some(Boolean);

  const loadRuns = useCallback(async () => {
    setLoading(true);
    setError('');
    const params = { page, limit: 15 };
    Object.entries(filters).forEach(([k, v]) => {
      if (v) params[k] = v;
    });

    try {
      const [runsRes, summaryRes] = await Promise.all([
        apiClient.get('/runs', { params }),
        apiClient.get('/stats/summary'),
      ]);
      setRunsPage(runsRes.data);
      setAvailable(summaryRes.data.availableFilters || { repos: [], branches: [], workflows: [] });
      setFlakyCount(summaryRes.data.flakyJobCount || 0);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load workflow runs');
    } finally {
      setLoading(false);
    }
  }, [filters, page]);

  useEffect(() => {
    loadRuns();
  }, [loadRuns]);

  function updateFilter(key, value) {
    setPage(1);
    setFilters((prev) => ({ ...prev, [key]: value }));
  }

  function copySha(e, sha) {
    e.stopPropagation();
    navigator.clipboard?.writeText(sha);
    setCopiedSha(sha);
    setTimeout(() => setCopiedSha(''), 1500);
  }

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
      />
      <input
        type="date"
        aria-label="To date"
        className="control"
        value={filters.to}
        onChange={(e) => updateFilter('to', e.target.value)}
      />
    </div>
  );

  return (
    <Layout flakyCount={flakyCount} topbarLeft={topbarLeft}>
      <div className="page-header">
        <div>
          <h1 className="page-title">Workflow runs</h1>
          <p className="page-subtitle">
            Browse all captured GitHub Actions runs. Click any row to inspect jobs and steps.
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
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setPage(1);
                setFilters(INITIAL_FILTERS);
              }}
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="alert-banner" role="alert">
          <span className="text-failure">{error}</span>
          <button type="button" className="btn btn-sm" onClick={loadRuns}>
            <RefreshCw size={14} />
            Retry
          </button>
        </div>
      )}

      <div className="card-flush">
        <div className="table-head-bar">
          <h2 className="card-title">All runs</h2>
          <span className="text-sm muted tabular">{runsPage.total} total runs</span>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Status</th>
                <th>Workflow</th>
                <th>Repository</th>
                <th>Branch</th>
                <th>Commit</th>
                <th>Attempt</th>
                <th className="text-right">Duration</th>
                <th className="text-right">Started</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} className="muted">
                    Loading workflow runs...
                  </td>
                </tr>
              ) : runsPage.items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="muted">
                    No runs found. Run <span className="mono">npm run seed</span> or push a commit
                    to your connected demo repo.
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
                    <td className="mono text-sm muted">{run.repoFullName}</td>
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
      </div>
    </Layout>
  );
}
