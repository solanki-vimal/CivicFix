const AppError = require('../utils/AppError');

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const allowedOrigin = new URL(process.env.CLIENT_URL).origin;

// CORS controls whether a browser can read a response; it does not prevent
// cross-site forms from sending cookie-authenticated mutations. Validate the
// browser-supplied origin for every unsafe request. Requests without browser
// origin metadata (for example server-to-server API clients) remain supported.
const verifyRequestOrigin = (req, res, next) => {
  if (SAFE_METHODS.has(req.method)) return next();

  const origin = req.get('origin');
  const referer = req.get('referer');
  const fetchSite = req.get('sec-fetch-site');
  let requestOrigin = origin;

  if (!requestOrigin && referer) {
    try {
      requestOrigin = new URL(referer).origin;
    } catch {
      return next(new AppError('Request origin could not be verified', 403));
    }
  }

  if (requestOrigin && requestOrigin !== allowedOrigin) {
    return next(new AppError('Request origin is not allowed', 403));
  }

  if (!requestOrigin && fetchSite === 'cross-site') {
    return next(new AppError('Cross-site requests are not allowed', 403));
  }

  next();
};

module.exports = verifyRequestOrigin;
