import { AlertTriangle, CheckCircle2, Clock, Loader2, MinusCircle, XCircle } from 'lucide-react';

export default function StatusBadge({ status, conclusion, variant }) {
  if (variant === 'flaky') {
    return (
      <span className="pill pill-warning" role="status">
        <AlertTriangle size={13} aria-hidden="true" />
        Flaky
      </span>
    );
  }

  if (variant === 'slow') {
    return (
      <span className="pill pill-neutral" role="status">
        <Clock size={12} aria-hidden="true" />
        Slow
      </span>
    );
  }

  if (status && status !== 'completed') {
    return (
      <span className="pill pill-running" role="status">
        <Loader2 size={13} className="spin" aria-hidden="true" />
        {status === 'in_progress' ? 'Running' : 'Queued'}
      </span>
    );
  }

  if (conclusion === 'success') {
    return (
      <span className="pill pill-success" role="status">
        <CheckCircle2 size={13} aria-hidden="true" />
        Passed
      </span>
    );
  }

  if (conclusion === 'failure' || conclusion === 'timed_out' || conclusion === 'action_required') {
    return (
      <span className="pill pill-failure" role="status">
        <XCircle size={13} aria-hidden="true" />
        Failed
      </span>
    );
  }

  return (
    <span className="pill pill-neutral" role="status">
      <MinusCircle size={13} aria-hidden="true" />
      {conclusion || 'Skipped'}
    </span>
  );
}
