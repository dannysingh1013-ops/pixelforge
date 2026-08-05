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

  await ensureUser(user);
  const sid = await createSession(user);
  if (!sid) {
    return json(res, 500, {
      success: false,
      code: 'SERVER_ERROR',
      message: 'Could not start a session. Please try again.'
    });
  }

  res.setHeader('Set-Cookie', SESSION_COOKIE + '=' + sid + '; ' + cookieOptions());
  const usage = await getUsage(user.sub);

  return json(res, 200, {
    success: true,
    user: { name: user.name, email: user.email, picture: user.picture },
    count: usage.count,
    remaining: usage.remaining,
    limit: usage.limit
  });
};
