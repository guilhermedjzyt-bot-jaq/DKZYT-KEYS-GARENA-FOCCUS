const crypto = require('node:crypto');

const COOKIE_NAME = 'dkyzt_admin_session';
const SESSION_SECONDS = 12 * 60 * 60;

function safeEqual(left, right) {
  const a = Buffer.from(String(left));
  const b = Buffer.from(String(right));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function sign(value, secret) {
  return crypto.createHmac('sha256', secret).update(value).digest('base64url');
}

function makeCookie(token, cookieSecure, maxAge = SESSION_SECONDS) {
  const sameSite = cookieSecure ? 'None' : 'Lax';
  const secure = cookieSecure ? '; Secure' : '';
  return `${COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=${sameSite}; Max-Age=${maxAge}${secure}`;
}

function createAuth({ adminPassword, sessionSecret, cookieSecure }) {
  function createSession() {
    const payload = Buffer.from(JSON.stringify({
      exp: Math.floor(Date.now() / 1000) + SESSION_SECONDS,
      csrf: crypto.randomBytes(24).toString('base64url')
    })).toString('base64url');
    return `${payload}.${sign(payload, sessionSecret)}`;
  }

  function readSession(req) {
    const cookieHeader = req.headers.cookie || '';
    const raw = cookieHeader.split(';').map((part) => part.trim()).find((part) => part.startsWith(`${COOKIE_NAME}=`));
    if (!raw) return null;
    const token = raw.slice(COOKIE_NAME.length + 1);
    const separator = token.lastIndexOf('.');
    if (separator < 1) return null;
    const payload = token.slice(0, separator);
    const signature = token.slice(separator + 1);
    if (!safeEqual(signature, sign(payload, sessionSecret))) return null;
    try {
      const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
      if (!data || !Number.isFinite(data.exp) || data.exp <= Math.floor(Date.now() / 1000) || typeof data.csrf !== 'string') return null;
      return data;
    } catch {
      return null;
    }
  }

  function requireAdmin(req, res, next) {
    const session = readSession(req);
    if (!session) return res.status(401).json({ status: 'error', message: 'Não autenticado' });
    req.adminSession = session;
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      const token = req.get('x-csrf-token') || '';
      if (!safeEqual(token, session.csrf)) return res.status(403).json({ status: 'error', message: 'Token de segurança inválido' });
    }
    next();
  }

  return {
    requireAdmin,
    authenticate(password) {
      return typeof password === 'string' && safeEqual(password, adminPassword);
    },
    newSession: createSession,
    csrfFor(token) {
      const req = { headers: { cookie: `${COOKIE_NAME}=${token}` } };
      return readSession(req)?.csrf || null;
    },
    setCookie(res, token) {
      res.setHeader('Set-Cookie', makeCookie(token, cookieSecure));
    },
    clearCookie(res) {
      res.setHeader('Set-Cookie', makeCookie('', cookieSecure, 0));
    }
  };
}

module.exports = { createAuth };
