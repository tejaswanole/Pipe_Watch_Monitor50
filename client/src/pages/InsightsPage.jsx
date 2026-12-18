import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Clock, Info, RefreshCw, XCircle } from 'lucide-react';
import apiClient from '../api/client';
import Layout from '../components/Layout';
import { formatDuration } from '../utils/formatters';

export default function InsightsPage() {
  const [insights, setInsights] = useState([]);
  const [failingSteps, setFailingSteps] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [insightsRes, stepsRes, summaryRes] = await Promise.all([
        apiClient.get('/insights'),
        apiClient.get('/steps/failing'),
        apiClient.get('/stats/summary'),
      ]);
      setInsights(insightsRes.data.items || []);
      setFailingSteps(stepsRes.data.items || []);
      setSummary(summaryRes.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load pipeline insights');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return (
    <Layout flakyCount={summary?.flakyJobCount || 0}>
      <div className="page-header">
        <div>
          <h1 className="page-title">Pipeline insights</h1>
          <p className="page-subtitle">
            Rule-based diagnostics highlighting flaky jobs, failing steps, slow runs, and branch
            recovery time.
          </p>
        </div>
        {summary && (
          <div className="chip mono">
            Avg branch recovery: {formatDuration(summary.avgRecoveryMs)}
          </div>
        )}
      </div>

      {error && (
        <div className="alert-banner" role="alert">
          <span className="text-failure">{error}</span>
          <button type="button" className="btn btn-sm" onClick={loadData}>
            <RefreshCw size={14} />
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="card">
          <div className="skeleton" style={{ height: 160, width: '100%' }} />
        </div>
      ) : (
        <>
          <section className="section-stack">
            <h2 className="card-title">What to fix first</h2>
            {insights.length === 0 ? (
              <div className="card muted">No diagnostic insights available yet.</div>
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

          <section className="card-flush">
            <div className="table-head-bar">
              <h2 className="card-title">Most failing steps</h2>
              <span className="text-sm muted tabular">{failingSteps.length} failing steps</span>
            </div>
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Step</th>
                    <th>Job</th>
                    <th className="text-right">Failures</th>
                    <th className="text-right">Total runs</th>
                    <th className="text-right">Failure rate</th>
                  </tr>
                </thead>
                <tbody>
                  {failingSteps.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="muted">
                        No step failures recorded yet.
                      </td>
                    </tr>
                  ) : (
                    failingSteps.map((step, idx) => (
                      <tr key={`${step.jobName}-${step.stepName}`}>
                        <td className="mono muted tabular">{idx + 1}</td>
                        <td>{step.stepName}</td>
                        <td className="mono text-sm muted">{step.jobName}</td>
                        <td className="text-right mono text-failure tabular">{step.failureCount}</td>
                        <td className="text-right mono muted tabular">{step.totalRuns}</td>
                        <td className="text-right mono tabular">{step.failureRate}%</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </Layout>
  );
}
