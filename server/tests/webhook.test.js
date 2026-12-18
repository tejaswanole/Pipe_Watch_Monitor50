process.env.GITHUB_WEBHOOK_SECRET = 'test_webhook_secret';
process.env.JWT_SECRET = 'test_jwt_secret';

const crypto = require('crypto');
const request = require('supertest');
const app = require('../src/app');
const Run = require('../src/models/Run');
const Job = require('../src/models/Job');
const { connectMemoryDb, clearMemoryDb, disconnectMemoryDb } = require('./setupDb');

function signPayload(payloadObj) {
  const raw = JSON.stringify(payloadObj);
  const sig =
    'sha256=' +
    crypto
      .createHmac('sha256', process.env.GITHUB_WEBHOOK_SECRET)
      .update(raw)
      .digest('hex');
  return { raw, sig };
}

beforeAll(async () => {
  await connectMemoryDb();
});

afterEach(async () => {
  await clearMemoryDb();
});

afterAll(async () => {
  await disconnectMemoryDb();
});

describe('POST /api/webhooks/github', () => {
  test('rejects webhook request with missing or invalid signature (401)', async () => {
    const res = await request(app)
      .post('/api/webhooks/github')
      .set('x-github-event', 'ping')
      .set('x-hub-signature-256', 'sha256=deadbeef')
      .send({ zen: 'hello' });

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  test('accepts signed ping webhook (200)', async () => {
    const { raw, sig } = signPayload({ zen: 'Keep it logically awesome.' });
    const res = await request(app)
      .post('/api/webhooks/github')
      .set('x-github-event', 'ping')
      .set('x-hub-signature-256', sig)
      .set('Content-Type', 'application/json')
      .send(raw);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, event: 'ping' });
  });

  test('rejects signed workflow_run with invalid Zod payload (400)', async () => {
    const { raw, sig } = signPayload({
      repository: { id: 1, full_name: 'tejas/demo' },
      workflow_run: { id: 'not-a-number' },
    });

    const res = await request(app)
      .post('/api/webhooks/github')
      .set('x-github-event', 'workflow_run')
      .set('x-hub-signature-256', sig)
      .set('Content-Type', 'application/json')
      .send(raw);

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(Array.isArray(res.body.errors)).toBe(true);
  });

  test('handles duplicate delivery idempotently and ignores stale out-of-order updates', async () => {
    const completedPayload = {
      repository: { id: 10, full_name: 'tejas/demo' },
      workflow_run: {
        id: 5001,
        name: 'Demo CI',
        head_branch: 'main',
        head_sha: 'abc1234',
        status: 'completed',
        conclusion: 'success',
        run_attempt: 1,
        run_started_at: '2026-12-18T10:00:00Z',
        updated_at: '2026-12-18T10:01:00Z',
      },
    };

    const signedCompleted = signPayload(completedPayload);
    const first = await request(app)
      .post('/api/webhooks/github')
      .set('x-github-event', 'workflow_run')
      .set('x-hub-signature-256', signedCompleted.sig)
      .set('Content-Type', 'application/json')
      .send(signedCompleted.raw);
    expect(first.status).toBe(200);

    // Duplicate delivery
    const duplicate = await request(app)
      .post('/api/webhooks/github')
      .set('x-github-event', 'workflow_run')
      .set('x-hub-signature-256', signedCompleted.sig)
      .set('Content-Type', 'application/json')
      .send(signedCompleted.raw);
    expect(duplicate.status).toBe(200);

    // Delayed older in_progress event must not overwrite completed status
    const stalePayload = {
      ...completedPayload,
      workflow_run: {
        ...completedPayload.workflow_run,
        status: 'in_progress',
        conclusion: null,
        updated_at: '2026-12-18T10:00:30Z',
      },
    };
    const signedStale = signPayload(stalePayload);
    const staleRes = await request(app)
      .post('/api/webhooks/github')
      .set('x-github-event', 'workflow_run')
      .set('x-hub-signature-256', signedStale.sig)
      .set('Content-Type', 'application/json')
      .send(signedStale.raw);
    expect(staleRes.status).toBe(200);

    const runs = await Run.find({ githubRunId: 5001 }).lean();
    expect(runs).toHaveLength(1);
    expect(runs[0].status).toBe('completed');
    expect(runs[0].conclusion).toBe('success');
    expect(runs[0].durationMs).toBe(60000);
  });

  test('stores workflow_job before workflow_run and backfills run metadata on arrival', async () => {
    const jobPayload = {
      repository: { id: 10, full_name: 'tejas/demo' },
      workflow_job: {
        id: 7001,
        run_id: 6001,
        name: 'flaky-integration',
        status: 'completed',
        conclusion: 'failure',
        started_at: '2026-12-18T11:00:00Z',
        completed_at: '2026-12-18T11:00:25Z',
        steps: [
          {
            number: 1,
            name: 'Run integration suite',
            status: 'completed',
            conclusion: 'failure',
          },
        ],
      },
    };

    const signedJob = signPayload(jobPayload);
    const jobRes = await request(app)
      .post('/api/webhooks/github')
      .set('x-github-event', 'workflow_job')
      .set('x-hub-signature-256', signedJob.sig)
      .set('Content-Type', 'application/json')
      .send(signedJob.raw);
    expect(jobRes.status).toBe(200);

    const runPayload = {
      repository: { id: 10, full_name: 'tejas/demo' },
      workflow_run: {
        id: 6001,
        name: 'Demo CI',
        head_branch: 'main',
        head_sha: 'sha999',
        status: 'completed',
        conclusion: 'failure',
        run_attempt: 1,
        run_started_at: '2026-12-18T11:00:00Z',
        updated_at: '2026-12-18T11:00:30Z',
      },
    };
    const signedRun = signPayload(runPayload);
    const runRes = await request(app)
      .post('/api/webhooks/github')
      .set('x-github-event', 'workflow_run')
      .set('x-hub-signature-256', signedRun.sig)
      .set('Content-Type', 'application/json')
      .send(signedRun.raw);
    expect(runRes.status).toBe(200);

    const storedJob = await Job.findOne({ githubJobId: 7001 }).lean();
    expect(storedJob.githubRunId).toBe(6001);
    expect(storedJob.workflowName).toBe('Demo CI');
    expect(storedJob.branch).toBe('main');
    expect(storedJob.commitSha).toBe('sha999');
    expect(storedJob.durationMs).toBe(25000);
  });
});
