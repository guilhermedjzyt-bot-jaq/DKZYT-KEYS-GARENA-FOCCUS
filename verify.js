const express = require('express');
const { INVALID_MESSAGE, verifyLicense } = require('../license-service');

function createVerifyRouter({ store }) {
  const router = express.Router();
  router.post('/', async (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const result = await verifyLicense(store, req.body && req.body.key, req.body && req.body.hwid);
      if (!result.valid) {
        return res.status(401).json({ status: 'error', message: INVALID_MESSAGE });
      }
      return res.status(200).json({ status: 'success', message: 'Key válida', expires_at: result.expiresAt });
    } catch (err) { next(err); }
  });
  return router;
}

module.exports = { createVerifyRouter };
