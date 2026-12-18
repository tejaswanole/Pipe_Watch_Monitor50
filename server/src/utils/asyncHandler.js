/**
 * Wraps an async Express route/middleware function and forwards any rejection to next().
 * @param {Function} fn
 */
function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

module.exports = asyncHandler;
