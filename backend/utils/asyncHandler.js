const RETRY_CODES = new Set(['40001', '40P01']);

module.exports = (fn) => async (req, res, next) => {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return await fn(req, res, next);
    } catch (err) {
      if (attempt === 0 && RETRY_CODES.has(err.code) && !res.headersSent) continue;
      return next(err);
    }
  }
};
