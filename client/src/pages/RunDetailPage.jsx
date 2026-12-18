import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  GitBranch,
  Loader2,
  MinusCircle,
  RefreshCw,
  Timer,
  XCircle,
} from 'lucide-react';
import apiClient from '../api/client';
import Layout from '../components/Layout';
import StatusBadge from '../components/StatusBadge';
import { formatDuration, formatRelativeTime, shortSha } from '../utils/formatters';

function getStepIcon(conclusion, status) {
  if (status && status !== 'completed') {
    return <Loader2 size={15} className="text-running spin" aria-hidden="true" />;
  }
  if (conclusion === 'success') {
    return <CheckCircle2 size={15} className="text-success" aria-hidden="true" />;
  }
  if (conclusion === 'failure' || conclusion === 'timed_out' || conclusion === 'action_required') {
    return <XCircle size={15} className="text-failure" aria-hidden="true" />;
  }
  return <MinusCircle size={15} className="muted" aria-hidden="true" />;
}

export default function RunDetailPage() {
  const { githubRunId } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [expandedJobs, setExpandedJobs] = useState({});
  const [copied, setCopied] = useState(false);

  const loadRun = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiClient.get(`/runs/${githubRunId}`);
      setData(res.data);

      // Auto-expand failed jobs so failure steps are immediately visible.
      const initialExpanded = {};
      for (const job of res.data.jobs || []) {
        if (job.conclusion === 'failure' || job.conclusion === 'timed_out') {
          initialExpanded[job.githubJobId] = true;
        }
      }
      setExpandedJobs(initialExpanded);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load run details');
    } finally {
      setLoading(false);
    }
  }, [githubRunId]);

  useEffect(() => {
    loadRun();
  }, [loadRun]);

  function toggleJob(jobId) {
    setExpandedJobs((prev) => ({ ...prev, [jobId]: !prev[jobId] }));
  }

  function copySha(sha) {
    navigator.clipboard?.writeText(sha);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  const run = data?.run;
  const jobs = data?.jobs || [];

  const topbarLeft = (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <Link to="/" className="btn btn-sm">
        <ArrowLeft size={14} aria-hidden="true" />
        Back to Dashboard
      </Link>
      {run && (
        <span className="mono text-sm muted">
          {run.repoFullName} #{run.githubRunId}
        </span>
      )}
    </div>
  );

  // Compute Gantt timeline bounds across the run and its jobs.
  const jobStartTimes = jobs
    .map((j) => (j.startedAt ? new Date(j.startedAt).getTime() : null))
    .filter((t) => t !== null);
  const runStartMs = run?.startedAt
    ? new Date(run.startedAt).getTime()
    : jobStartTimes.length > 0
      ? Math.min(...jobStartTimes)
      : 0;
  const jobEndTimes = jobs
    .map((j) => (j.completedAt ? new Date(j.completedAt).getTime() : null))
    .filter((t) => t !== null);
  const maxEndMs = Math.max(
    run?.completedAt ? new Date(run.completedAt).getTime() : runStartMs + (run?.durationMs || 1000),
    ...jobEndTimes,
    runStartMs + 1000
  );
  const totalSpanMs = Math.max(1000, maxEndMs - runStartMs);

  return (
    <Layout topbarLeft={topbarLeft}>
      {error && (
        <div className="alert-banner" role="alert">
          <span className="text-failure">{error}</span>
          <button type="button" className="btn btn-sm" onClick={loadRun}>
            <RefreshCw size={14} />
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="card">
          <div className="skeleton" style={{ height: 140, width: '100%' }} />
        </div>
      ) : (
        run && (
          <>
            <section className="card" style={{ padding: 24 }}>
              <div className="page-header">
                <div className="section-stack" style={{ gap: 10 }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                    <h1 className="page-title">{run.workflowName}</h1>
                    <StatusBadge status={run.status} conclusion={run.conclusion} />
                    {run.isSlow && <StatusBadge variant="slow" />}
                    <span className="chip mono">
                      <GitBranch size={12} aria-hidden="true" />
                      {run.branch}
                    </span>
                    <button
                      type="button"
                      className="chip chip-btn mono"
                      onClick={() => copySha(run.commitSha)}
                    >
                      {shortSha(run.commitSha)}
                      {copied ? <Check size={12} /> : <Copy size={12} />}
                    </button>
                  </div>

                  <div
                    className="muted"
                    style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 16 }}
                  >
                    <span className="mono text-sm" style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                      <Timer size={14} aria-hidden="true" />
                      {formatDuration(run.durationMs)}
                    </span>
                    <span>Attempt #{run.runAttempt || 1}</span>
                    <span className="mono text-sm">
                      Started {formatRelativeTime(run.startedAt || run.createdAt)}
                    </span>
                  </div>
                </div>

                {run.htmlUrl && (
                  <a
                    href={run.htmlUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="btn"
                  >
                    <ExternalLink size={15} aria-hidden="true" />
                    Open in GitHub
                  </a>
                )}
              </div>
            </section>

            <div className="detail-grid">
              <div className="section-stack" style={{ gap: 20 }}>
                {/* Jobs Gantt Timeline */}
                <section className="card">
                  <div className="card-header">
                    <h2 className="card-title">Jobs timeline</h2>
                    <span className="mono text-sm muted tabular">
                      {formatDuration(totalSpanMs)}
                    </span>
                  </div>

                  {jobs.length === 0 ? (
                    <p className="muted">No job telemetry received for this run yet.</p>
                  ) : (
                    <div className="section-stack">
                      {jobs.map((job) => {
                        const jStart = job.startedAt
                          ? new Date(job.startedAt).getTime()
                          : runStartMs;
                        const jDur = job.durationMs ?? 1000;
                        const leftPct = Math.max(
                          0,
                          Math.min(95, ((jStart - runStartMs) / totalSpanMs) * 100)
                        );
                        const widthPct = Math.max(
                          4,
                          Math.min(100 - leftPct, (jDur / totalSpanMs) * 100)
                        );
                        const barColor =
                          job.conclusion === 'success'
                            ? 'var(--success)'
                            : job.conclusion === 'failure'
                              ? 'var(--failure)'
                              : job.status === 'in_progress'
                                ? 'var(--running)'
                                : 'var(--muted)';

                        return (
                          <div key={job.githubJobId} className="gantt-row">
                            <span
                              className={`mono text-sm ${job.conclusion === 'failure' ? 'text-failure' : ''}`}
                              style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}
                            >
                              {job.name}
                            </span>
                            <div className="gantt-track">
                              <div
                                className="gantt-bar"
                                style={{
                                  left: `${leftPct}%`,
                                  width: `${widthPct}%`,
                                  background: barColor,
                                }}
                              />
                            </div>
                            <span className="mono text-sm muted text-right tabular">
                              {formatDuration(job.durationMs)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* Expandable Jobs & Steps */}
                <section className="section-stack">
                  <h2 className="card-title">Jobs &amp; steps</h2>
                  {jobs.length === 0 ? (
                    <div className="card muted">No jobs recorded for this run.</div>
                  ) : (
                    jobs.map((job) => {
                      const isExpanded = Boolean(expandedJobs[job.githubJobId]);
                      const isFailed =
                        job.conclusion === 'failure' || job.conclusion === 'timed_out';

                      return (
                        <div
                          key={job.githubJobId}
                          className={`job-accordion ${isFailed ? 'failed' : ''}`}
                        >
                          <button
                            type="button"
                            className="job-trigger"
                            aria-expanded={isExpanded}
                            onClick={() => toggleJob(job.githubJobId)}
                          >
                            <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                              {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                              {getStepIcon(job.conclusion, job.status)}
                              <span className="mono" style={{ fontWeight: 500 }}>
                                {job.name}
                              </span>
                            </span>
                            <span className="mono text-sm muted tabular">
                              {formatDuration(job.durationMs)}
                            </span>
                          </button>

                          {isExpanded && (
                            <div className="steps-list">
                              {(job.steps || []).length === 0 ? (
                                <div className="step-row muted">No step details recorded.</div>
                              ) : (
                                job.steps.map((step) => {
                                  const stepFailed =
                                    step.conclusion === 'failure' ||
                                    step.conclusion === 'timed_out';
                                  const stepDuration =
                                    step.startedAt && step.completedAt
                                      ? Math.max(
                                          0,
                                          new Date(step.completedAt) - new Date(step.startedAt)
                                        )
                                      : null;

                                  return (
                                    <div
                                      key={`${job.githubJobId}-${step.number}`}
                                      className={`step-row ${stepFailed ? 'step-failed' : ''}`}
                                    >
                                      <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                        {getStepIcon(step.conclusion, step.status)}
                                        <span className={stepFailed ? 'text-failure' : ''}>
                                          {step.number}. {step.name}
                                        </span>
                                      </span>
                                      <span className="mono text-sm muted tabular">
                                        {stepDuration !== null
                                          ? formatDuration(stepDuration)
                                          : step.conclusion || step.status || '—'}
                                      </span>
                                    </div>
                                  );
                                })
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </section>
              </div>

              {/* Right Column Metadata */}
              <aside className="card section-stack">
                <h2 className="card-title">Run summary</h2>
                <div className="section-stack text-sm" style={{ gap: 10 }}>
                  <div>
                    <div className="muted">Repository</div>
                    <div className="mono">{run.repoFullName}</div>
                  </div>
                  <div>
                    <div className="muted">Commit SHA</div>
                    <div className="mono" style={{ wordBreak: 'break-all' }}>
                      {run.commitSha}
                    </div>
                  </div>
                  <div>
                    <div className="muted">Jobs executed</div>
                    <div className="mono tabular">{jobs.length}</div>
                  </div>
                  {run.baselineMeanMs !== null && run.baselineMeanMs !== undefined && (
                    <div>
                      <div className="muted">Workflow baseline avg</div>
                      <div className="mono tabular">{formatDuration(run.baselineMeanMs)}</div>
                    </div>
                  )}
                </div>
              </aside>
            </div>
          </>
        )
      )}
    </Layout>
  );
}
