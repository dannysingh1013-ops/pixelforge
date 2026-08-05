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

  const user = await getSession(req);
  const googleClientId = process.env.GOOGLE_CLIENT_ID || null;

  if (!user) {
    return json(res, 200, {
      success: true,
      configured: true,
      authenticated: false,
      limit: FREE_LIMIT,
      googleClientId
    });
  }

  const usage = await getUsage(user.sub);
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
