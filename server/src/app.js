const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const webhookRoutes = require('./routes/webhookRoutes');
const authRoutes = require('./routes/authRoutes');
const badgeRoutes = require('./routes/badgeRoutes');
const apiRoutes = require('./routes/apiRoutes');
const requireAuth = require('./middleware/authMiddleware');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const app = express();

const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(helmet());
app.use(
  cors({
    origin: allowedOrigins.length === 1 ? allowedOrigins[0] : allowedOrigins,
    credentials: true,
  })
);

// Capture raw request bytes before JSON parsing so GitHub HMAC-SHA256 verification
// can hash the exact payload bytes GitHub signed.
app.use(
  express.json({
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  })
);

// Public endpoints (health, HMAC-verified webhooks, SVG badge, login).
app.get('/api/health', (_req, res) => {
  res.status(200).json({ status: 'ok' });
});
app.use('/api/webhooks', webhookRoutes);
app.use('/api/badge', badgeRoutes);
app.use('/api/auth', authRoutes);

// All remaining /api/* endpoints require a valid JWT.
app.use('/api', requireAuth, apiRoutes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
