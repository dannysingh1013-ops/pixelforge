// GET /api/usage — returns auth state + remaining free uses + Google client id.
// Also serves the public GOOGLE_CLIENT_ID to the frontend so it can initialise
// the Google sign-in button without any secret in the page source.

const { json, isConfigured, getSession, getUsage, FREE_LIMIT } = require('./_lib');

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') {
    return json(res, 405, { success: false, code: 'METHOD_NOT_ALLOWED' });
  }

  if (!isConfigured()) {
    // Feature not configured yet — the site keeps working exactly as before.
    return json(res, 200, {
      success: true,
      configured: false,
      limit: FREE_LIMIT
    });
  }

  let user = null;
  try {
    user = await getSession(req);
  } catch (e) {
    return json(res, 500, {
      success: false,
      code: 'SERVER_ERROR',
      message: 'Something went wrong on our side. Please try again in a moment.'
    });
  }
  // Trim to match validClientId() in _lib.js — a trailing-space env var must not
  // arm the gate with a value that fails the aud comparison on every login.
  const googleClientId = (process.env.GOOGLE_CLIENT_ID || '').trim() || null;

  if (!user) {
    return json(res, 200, {
      success: true,
      configured: true,
      authenticated: false,
      limit: FREE_LIMIT,
      googleClientId
    });
  }

  let usage;
  try {
    usage = await getUsage(user.sub);
  } catch (e) {
    return json(res, 500, {
      success: false,
      code: 'SERVER_ERROR',
      message: 'Something went wrong on our side. Please try again in a moment.'
    });
  }
  return json(res, 200, {
    success: true,
    configured: true,
    authenticated: true,
    user: { name: user.name, email: user.email, picture: user.picture },
    count: usage.count,
    remaining: usage.remaining,
    limit: usage.limit,
    googleClientId
  });
};
