// POST /api/process — the authoritative gate for each live-demo image.
// Verifies the session cookie, then ATOMICALLY consumes one of the account's
// 5 free uses (Redis Lua). A malicious user calling this directly can never
// exceed the limit, and clearing browser storage cannot reset the count.

const { json, isConfigured, getSession, consumeUse, FREE_LIMIT } = require('./_lib');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return json(res, 405, { success: false, code: 'METHOD_NOT_ALLOWED' });
  }
  if (!isConfigured()) {
    return json(res, 503, {
      success: false,
      code: 'NOT_CONFIGURED',
      message: 'The demo gate is not configured yet.'
    });
  }

  let user;
  let count;
  try {
    user = await getSession(req);
    if (!user) {
      return json(res, 401, {
        success: false,
        code: 'AUTH_REQUIRED',
        message: 'Please log in with Google to use the live demo.'
      });
    }
    count = await consumeUse(user.sub);
  } catch (e) {
    // A DB outage must NEVER be reported as "limit reached" — only as a 500.
    return json(res, 500, {
      success: false,
      code: 'SERVER_ERROR',
      message: 'Something went wrong on our side. Please try again in a moment.'
    });
  }

  if (count === -1) {
    return json(res, 429, {
      success: false,
      code: 'FREE_LIMIT_REACHED',
      message: 'You have reached your free PixelForge demo limit.'
    });
  }

  return json(res, 200, {
    success: true,
    count,
    remaining: Math.max(0, FREE_LIMIT - count),
    limit: FREE_LIMIT
  });
};
