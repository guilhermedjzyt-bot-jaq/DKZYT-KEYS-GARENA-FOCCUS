const express = require('express');
require('dotenv').config();
const helmet = require('helmet');
const path = require('node:path');
const { rateLimit } = require('express-rate-limit');

// DKZYT FIX: Apontando direto para os arquivos na raiz (sem a pasta src)
const { createDatabase } = require('./db');
const { createAdminRouter } = require('./admin');
const { createVerifyRouter } = require('./verify');

function createApp({ store, adminPassword, sessionSecret, cookieSecure = true }) {
  if (!store) throw new Error('A store de banco é obrigatória.');
  if (!adminPassword) throw new Error('Configure ADMIN_PASSWORD.');
  if (!sessionSecret) throw new Error('Configure ADMIN_SESSION_SECRET.');

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'"],
        imgSrc: ["'self'", 'data:'],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"]
      }
    }
  }));
  app.use(express.json({ limit: '12kb' }));

  app.get('/health', (_req, res) => res.status(200).json({ status: 'ok' }));
  app.get('/', (_req, res) => res.redirect(302, '/admin'));
  
  // DKZYT FIX: O index.html está na raiz, então tiramos a pasta public/
  app.get('/admin', (_req, res) => res.sendFile(path.join(__dirname, 'index.html')));

  app.use('/api/verify', rateLimit({
    windowMs: 60 * 1000,
    limit: 60,
    standardHeaders: 'draft-8',
    legacyHeaders: false
  }));
  app.use('/api/verify', createVerifyRouter({ store }));
  app.use('/api/admin', createAdminRouter({ store, adminPassword, sessionSecret, cookieSecure }));

  // DKZYT FIX: Servindo os arquivos estáticos da raiz (como o styles.css)
  app.use(express.static(__dirname, { etag: true, maxAge: '1h' }));

  app.use((req, res) => {
    if (req.path.startsWith('/api/')) return res.status(404).json({ status: 'error', message: 'Rota não encontrada' });
    return res.status(404).send('Página não encontrada.');
  });
  app.use((err, _req, res, _next) => {
    if (err && err.type === 'entity.parse.failed') {
      return res.status(400).json({ status: 'error', message: 'JSON inválido' });
    }
    console.error('Erro da aplicação:', err && err.message ? err.message : err);
    return res.status(500).json({ status: 'error', message: 'Erro interno do servidor' });
  });
  return app;
}

async function startServer() {
  const databasePath = process.env.DATABASE_PATH || path.join(__dirname, 'data', 'keys.sqlite');
  const databaseUrl = process.env.TURSO_DATABASE_URL || '';
  const databaseToken = process.env.TURSO_AUTH_TOKEN || '';
  
  if (Boolean(databaseUrl) !== Boolean(databaseToken)) {
    throw new Error('Configure TURSO_DATABASE_URL e TURSO_AUTH_TOKEN juntos.');
  }
  if (process.env.NODE_ENV === 'production' && !databaseUrl) {
    throw new Error('Turso é obrigatório em produção: configure TURSO_DATABASE_URL e TURSO_AUTH_TOKEN.');
  }

  const adminPassword = process.env.ADMIN_PASSWORD || '';
  const sessionSecret = process.env.ADMIN_SESSION_SECRET || '';
  if (!adminPassword) throw new Error('ADMIN_PASSWORD é obrigatório.');
  if (!sessionSecret) throw new Error('ADMIN_SESSION_SECRET é obrigatório.');

  const store = await createDatabase({ url: databaseUrl, authToken: databaseToken, databasePath });
  const app = createApp({
    store,
    adminPassword,
    sessionSecret,
    cookieSecure: process.env.COOKIE_SECURE !== 'false'
  });

  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || '0.0.0.0';
  const server = app.listen(port, host, () => {
    console.log(`DKZYT Keys ouvindo em ${host}:${port}; banco: ${store.mode}`);
  });
  const shutdown = () => server.close(async () => {
    await store.close();
    process.exit(0);
  });
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

if (require.main === module) {
  startServer().catch((err) => {
    console.error('Falha ao iniciar:', err.message);
    process.exit(1);
  });
}

module.exports = { createApp, startServer };