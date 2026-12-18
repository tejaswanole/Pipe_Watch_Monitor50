const crypto = require('crypto');
const ApiError = require('../utils/ApiError');

/**
 * Verifies GitHub's X-Hub-Signature-256 HMAC header against the raw request body
 * using constant-time comparison to avoid timing attacks.
 */
function verifyGithubSignature(req, _res, next) {
  const secret = process.env.GITHUB_WEBHOOK_SECRET;
  if (!secret) {
    return next(new ApiError(500, 'GITHUB_WEBHOOK_SECRET is not configured'));
  }

  const signature = req.get('x-hub-signature-256');
  if (!signature || !signature.startsWith('sha256=') || !Buffer.isBuffer(req.rawBody)) {
    return next(new ApiError(401, 'Missing or invalid webhook signature'));
  }

  const expected =
    'sha256=' + crypto.createHmac('sha256', secret).update(req.rawBody).digest('hex');

  const sigBuffer = Buffer.from(signature, 'utf8');
  const expectedBuffer = Buffer.from(expected, 'utf8');

  if (
    sigBuffer.length !== expectedBuffer.length ||
    !crypto.timingSafeEqual(sigBuffer, expectedBuffer)
  ) {
    return next(new ApiError(401, 'Invalid GitHub webhook signature'));
  }

  return next();
}

module.exports = verifyGithubSignature;
