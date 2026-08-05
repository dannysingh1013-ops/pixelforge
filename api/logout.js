// POST /api/logout — destroys the server-side session and clears the cookie.

const { json, destroySession, SESSION_COOKIE } = require('./_lib');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return json(res, 405, { success: false, code: 'METHOD_NOT_ALLOWED' });
  }

  await destroySession(req);
  res.setHeader('Set-Cookie', SESSION_COOKIE + '=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
  return json(res, 200, { success: true });
};
