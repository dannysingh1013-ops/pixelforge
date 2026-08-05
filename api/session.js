// POST /api/session — exchange a Google ID token for a server-side session.
// Verifies the token server-side, creates the usage record, and sets an
// httpOnly session cookie. The cookie is the ONLY thing the frontend holds.

const {
  json,
  isConfigured,
  verifyGoogleIdToken,
  ensureUser,
  getUsage,
  createSession,
  SESSION_COOKIE,
  cookieOptions
} = require('./_lib');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return json(res, 405, { success: false, code: 'METHOD_NOT_ALLOWED' });
  }
  if (!isConfigured()) {
    return json(res, 503, {
      success: false,
      code: 'NOT_CONFIGURED',
      message: 'Google login is not configured yet.'
    });
  }

  let body = {};
  if (req.body && typeof req.body === 'object') body = req.body;

  const user = await verifyGoogleIdToken(body.credential);
  if (!user) {
    return json(res, 401, {
      success: false,
      code: 'AUTH_REQUIRED',
      message: 'We could not verify your Google sign-in. Please try again.'
    });
  }

  let sid;
  let usage;
  try {
    await ensureUser(user);
    sid = await createSession(user);
    if (!sid) {
      return json(res, 500, {
        success: false,
        code: 'SERVER_ERROR',
        message: 'Could not start a session. Please try again.'
      });
    }
    usage = await getUsage(user.sub);
  } catch (e) {
    return json(res, 500, {
      success: false,
      code: 'SERVER_ERROR',
      message: 'Something went wrong on our side. Please try again in a moment.'
    });
  }

  // Cookie ships only AFTER the whole success path — a 500 never carries one.
  res.setHeader('Set-Cookie', SESSION_COOKIE + '=' + sid + '; ' + cookieOptions());
  return json(res, 200, {
    success: true,
    user: { name: user.name, email: user.email, picture: user.picture },
    count: usage.count,
    remaining: usage.remaining,
    limit: usage.limit
  });
};
