import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import apiClient from '../api/client';
import Layout from '../components/Layout';
import StatusBadge from '../components/StatusBadge';

export default function FlakyJobsPage() {
  const [jobs, setJobs] = useState([]);
  const [selectedKey, setSelectedKey] = useState('');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('score');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadFlaky = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiClient.get('/jobs/flaky');
      const items = res.data.items || [];
      setJobs(items);
      if (items.length > 0) {
        const first = items[0];
        setSelectedKey(`${first.repoFullName}::${first.branch}::${first.jobName}`);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load flaky jobs');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFlaky();
  }, [loadFlaky]);

  const filteredJobs = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? jobs.filter(
          (j) =>
            j.jobName.toLowerCase().includes(q) ||
            j.branch.toLowerCase().includes(q) ||
            j.repoFullName.toLowerCase().includes(q)
        )
      : jobs.slice();

    return list.sort((a, b) =>
      sortBy === 'executions'
        ? b.recentExecutions - a.recentExecutions
        : b.flakinessScore - a.flakinessScore
    );
  }, [jobs, search, sortBy]);

  const selectedJob =
    filteredJobs.find(
      (j) => `${j.repoFullName}::${j.branch}::${j.jobName}` === selectedKey
    ) || filteredJobs[0] || null;

  return (
    <Layout flakyCount={jobs.length}>
      <div className="page-header">
        <div>
          <h1 className="page-title">Flaky jobs</h1>
          <p className="page-subtitle">
            Jobs flagged for failing and passing on the same commit SHA, or alternating pass/fail
            with score ≥ 40.
          </p>
        </div>

        <div className="filter-bar">
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
            <Search
              size={14}
              className="muted"
              style={{ position: 'absolute', left: 10, pointerEvents: 'none' }}
            />
            <input
              type="search"
              aria-label="Search flaky jobs"
              placeholder="Search jobs..."
              className="control"
              style={{ paddingLeft: 30, minWidth: 200 }}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            aria-label="Sort flaky jobs"
            className="control"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
          >
            <option value="score">Sort: Flakiness score</option>
            <option value="executions">Sort: Executions</option>
          </select>
        </div>
      </div>

      {error && (
        <div className="alert-banner" role="alert">
          <span className="text-failure">{error}</span>
          <button type="button" className="btn btn-sm" onClick={loadFlaky}>
            <RefreshCw size={14} />
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="card">
          <div className="skeleton" style={{ height: 180, width: '100%' }} />
        </div>
      ) : filteredJobs.length === 0 ? (
        <div className="card muted">
          No flaky jobs detected. Jobs are flagged when they both pass and fail on the same commit
          or score ≥ 40 across 5+ runs.
        </div>
      ) : (
        <div className="detail-grid">
          <div className="card-flush">
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Job</th>
                    <th>Flakiness score</th>
                    <th className="text-right">Runs</th>
                    <th className="text-right">Re-run flips</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredJobs.map((job) => {
                    const key = `${job.repoFullName}::${job.branch}::${job.jobName}`;
                    const isSelected =
                      selectedJob &&
                      `${selectedJob.repoFullName}::${selectedJob.branch}::${selectedJob.jobName}` ===
                        key;
                    return (
                      <tr
                        key={key}
                        className="row-clickable"
                        style={isSelected ? { background: 'var(--surface-elevated)' } : undefined}
                        onClick={() => setSelectedKey(key)}
                      >
                        <td>
                          <div className="mono" style={{ fontWeight: 500 }}>
                            {job.jobName}
                          </div>
                          <div className="text-sm muted">
                            {job.repoFullName} · {job.branch}
                          </div>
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
                        <td className="text-right mono tabular">{job.rerunFlipCommits}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {selectedJob && (
            <aside className="card section-stack" style={{ gap: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <div>
                  <h2 className="card-title mono">{selectedJob.jobName}</h2>
                  <div className="text-sm muted">
                    {selectedJob.repoFullName} · {selectedJob.branch}
                  </div>
                </div>
                <StatusBadge variant="flaky" />
              </div>

              <div className="section-stack" style={{ gap: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                  <span>Recent executions (oldest → newest)</span>
                  <span className="muted tabular">
                    {selectedJob.passCount} pass · {selectedJob.failCount} fail
                  </span>
                </div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(10, minmax(0, 1fr))',
                    gap: 4,
                  }}
                >
                  {(selectedJob.recentOutcomes || []).map((outcome, idx) => (
                    <span
                      key={idx}
                      title={outcome === 'success' ? 'Passed' : 'Failed'}
                      style={{
                        height: 20,
                        borderRadius: 4,
                        background: outcome === 'success' ? 'var(--success)' : 'var(--failure)',
                      }}
                    />
                  ))}
                </div>
              </div>

              <div
                style={{
                  padding: 12,
                  borderRadius: 6,
                  background: 'var(--bg)',
                  border: '1px solid var(--border)',
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 500, marginBottom: 4 }}>
                  Why flagged (Score {selectedJob.flakinessScore})
                </div>
                <ul style={{ margin: 0, paddingLeft: 18 }} className="muted text-sm">
                  {(selectedJob.reasons || []).map((reason, idx) => (
                    <li key={idx}>{reason}</li>
                  ))}
                </ul>
              </div>
            </aside>
          )}
        </div>
      )}
    </Layout>
  );
}
