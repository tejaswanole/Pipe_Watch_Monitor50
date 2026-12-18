process.env.GITHUB_WEBHOOK_SECRET = 'test_webhook_secret';
process.env.JWT_SECRET = 'test_jwt_secret';

const bcrypt = require('bcryptjs');
const request = require('supertest');
const app = require('../src/app');
const User = require('../src/models/User');
const Run = require('../src/models/Run');
const { connectMemoryDb, clearMemoryDb, disconnectMemoryDb } = require('./setupDb');

beforeAll(async () => {
  await connectMemoryDb();
});

afterEach(async () => {
  await clearMemoryDb();
});

afterAll(async () => {
  await disconnectMemoryDb();
});

async function seedAdminAndRuns() {
  const passwordHash = await bcrypt.hash('secret123', 10);
  await User.create({
    email: 'admin@pipewatch.local',
    passwordHash,
    role: 'admin',
  });

  await Run.create([
    {
      githubRunId: 101,
      repoFullName: 'tejas/demo',
      workflowName: 'Demo CI',
      branch: 'main',
      commitSha: 'sha1',
      status: 'completed',
      conclusion: 'success',
      durationMs: 20000,
      startedAt: new Date('2026-12-18T10:00:00Z'),
      completedAt: new Date('2026-12-18T10:00:20Z'),
    },
    {
      githubRunId: 102,
      repoFullName: 'tejas/demo',
      workflowName: 'Demo CI',
      branch: 'feat/ui',
      commitSha: 'sha2',
      status: 'completed',
      conclusion: 'failure',
      durationMs: 40000,
      startedAt: new Date('2026-12-18T11:00:00Z'),
      completedAt: new Date('2026-12-18T11:00:40Z'),
    },
  ]);
}

describe('Auth, Stats API, and SVG Badge', () => {
  test('blocks protected /api/* routes when Authorization header is missing or invalid (401)', async () => {
    const noToken = await request(app).get('/api/stats/summary');
    expect(noToken.status).toBe(401);
    expect(noToken.body.success).toBe(false);

    const badToken = await request(app)
      .get('/api/stats/summary')
      .set('Authorization', 'Bearer invalid.jwt.token');
    expect(badToken.status).toBe(401);
  });

  test('issues a valid JWT on POST /api/auth/login for seeded admin user', async () => {
    await seedAdminAndRuns();

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@pipewatch.local', password: 'secret123' });

    expect(res.status).toBe(200);
    expect(typeof res.body.token).toBe('string');
    expect(res.body.user.email).toBe('admin@pipewatch.local');
  });

  test('returns filtered summary stats on GET /api/stats/summary with valid JWT', async () => {
    await seedAdminAndRuns();

    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@pipewatch.local', password: 'secret123' });

    const allRes = await request(app)
      .get('/api/stats/summary')
      .set('Authorization', `Bearer ${login.body.token}`);

    expect(allRes.status).toBe(200);
    expect(allRes.body.totalRuns).toBe(2);
    expect(allRes.body.successRate).toBe(50);
    expect(allRes.body.avgDurationMs).toBe(30000);

    const branchRes = await request(app)
      .get('/api/stats/summary?branch=main')
      .set('Authorization', `Bearer ${login.body.token}`);

    expect(branchRes.status).toBe(200);
    expect(branchRes.body.totalRuns).toBe(1);
    expect(branchRes.body.successRate).toBe(100);
  });

  test('renders public SVG pass-rate badge on GET /api/badge/:owner/:repo.svg without auth', async () => {
    await seedAdminAndRuns();

    const res = await request(app).get('/api/badge/tejas/demo.svg');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('image/svg+xml');
    const body = Buffer.isBuffer(res.body) ? res.body.toString('utf8') : res.text;
    expect(body).toContain('<svg');
    expect(body).toContain('50% pass');
  });
});
