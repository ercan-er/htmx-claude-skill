'use strict';

const crypto = require('crypto');

const COOKIE = 'hub_csrf';
const HEADER = 'x-csrf-token';
const FIELD = '_csrf';

function readCookie(req, name) {
  for (const part of String(req.headers.cookie || '').split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) {
      return decodeURIComponent(rest.join('='));
    }
  }
  return null;
}

/** Gives every page a token, kept in a cookie and sent back by htmx in a header (double submit). */
function issueToken(req, res, next) {
  let token = readCookie(req, COOKIE);
  if (!token || !/^[a-f0-9]{64}$/.test(token)) {
    token = crypto.randomBytes(32).toString('hex');
    res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'strict', secure: req.secure });
  }
  res.locals.csrfToken = token;
  next();
}

/** Refuses a write whose header or form field does not match the cookie. */
function requireToken(req, res, next) {
  const expected = readCookie(req, COOKIE);
  const sent = req.get(HEADER) || (req.body && req.body[FIELD]);
  const valid = expected && sent && expected.length === sent.length
    && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(sent));
  if (!valid) {
    res.status(403).send('<p class="error">This form expired. Reload the page and try again.</p>');
    return;
  }
  next();
}

module.exports = { issueToken, requireToken, CSRF_FIELD: FIELD };
