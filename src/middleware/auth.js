// This file checks that whoever is calling the dashboard API has
// actually logged in. The React dashboard sends back a "token" (a
// signed piece of text it got when logging in) with every request,
// in a header called Authorization. This middleware checks that
// token is genuine and hasn't been tampered with before letting the
// request through to the actual route handler.
const jwt = require('jsonwebtoken');

function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({ error: 'Not logged in' });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.staffUser = payload; // { id, name, role }
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Session expired, please log in again' });
  }
}

module.exports = { requireAuth };
