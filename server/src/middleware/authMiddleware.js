const jwt = require('jsonwebtoken');
const ApiError = require('../utils/ApiError');

/**
 * Verifies the Bearer JWT on protected /api/* routes.
 */
function requireAuth(req, _res, next) {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    return next(new ApiError(500, 'JWT_SECRET is not configured'));
  }

  const authHeader = req.get('authorization') || '';
  const [scheme, token] = authHeader.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return next(new ApiError(401, 'Authorization token required'));
  }

  try {
    req.user = jwt.verify(token, secret);
    return next();
  } catch (_err) {
    return next(new ApiError(401, 'Invalid or expired token'));
  }
}

module.exports = requireAuth;
