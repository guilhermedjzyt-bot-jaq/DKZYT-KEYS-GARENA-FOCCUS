const express = require('express');
const { rateLimit } = require('express-rate-limit');
const { createAuth } = require('../auth');
const { createLicense } = require('../license-service');

function createAdminRouter({ store, adminPassword, sessionSecret, cookieSecure }) {
  const router = express.Router();
  const auth = createAuth({ adminPassword, sessionSecret, cookieSecure });
  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { status: 'error', message: 'Muitas tentativas. Aguarde alguns minutos.' }
  });

  router.post('/login', loginLimiter, (req, res) => {
    if (!auth.authenticate(req.body && req.body.password)) {
      return res.status(401).json({ status: 'error', message: 'Senha incorreta' });
    }
    const session = auth.newSession();
    auth.setCookie(res, session);
    return res.json({ status: 'success', csrf: auth.csrfFor(session) });
  });

  router.get('/session', auth.requireAdmin, (req, res) => {
    res.json({ status: 'success', csrf: req.adminSession.csrf });
  });

  router.post('/logout', auth.requireAdmin, (_req, res) => {
    auth.clearCookie(res);
    res.json({ status: 'success' });
  });

  router.get('/keys', auth.requireAdmin, async (_req, res, next) => {
    try {
      res.json({ keys: await store.listKeys() });
    } catch (err) { next(err); }
  });

  router.post('/keys', auth.requireAdmin, async (req, res, next) => {
    try {
      const license = await createLicense(store, req.body && req.body.duration);
      res.status(201).json({ key: license.key, created_at: license.created_at, expires_at: license.expires_at });
    } catch (err) {
      if (err.statusCode) return res.status(err.statusCode).json({ status: 'error', message: err.message });
      next(err);
    }
  });

  router.patch('/keys/:key/deactivate', auth.requireAdmin, async (req, res, next) => {
    try {
      const key = String(req.params.key || '').toUpperCase();
      if (!await store.deactivateKey(key)) return res.status(404).json({ status: 'error', message: 'Key não encontrada ou já desativada' });
      return res.json({ status: 'success' });
    } catch (err) { next(err); }
  });

  router.delete('/keys/:key', auth.requireAdmin, async (req, res, next) => {
    try {
      const key = String(req.params.key || '').toUpperCase();
      if (!await store.deleteKey(key)) return res.status(404).json({ status: 'error', message: 'Key não encontrada' });
      return res.json({ status: 'success' });
    } catch (err) { next(err); }
  });

  return router;
}

module.exports = { createAdminRouter };
