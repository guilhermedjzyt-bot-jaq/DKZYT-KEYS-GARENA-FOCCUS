const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, before, test } = require('node:test');
const request = require('supertest');
const { createDatabase } = require('../src/db');
const { createApp } = require('../server');

let tempDir;
let databasePath;
let store;
let app;
let agent;
let csrf;

before(async () => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dkyzt-test-'));
  databasePath = path.join(tempDir, 'keys.sqlite');
  store = await createDatabase(databasePath);
  app = createApp({
    store,
    adminPassword: 'DKZYT_ADMIN',
    sessionSecret: 'test-session-secret-long-enough-for-tests-only',
    cookieSecure: false
  });
  agent = request.agent(app);
});

after(async () => {
  if (store) await store.close();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

test('painel recusa visitante e autentica admin com senha', async () => {
  await request(app).get('/admin').expect(200).expect(/Gerenciar Keys/);
  const blocked = await request(app).get('/api/admin/keys').expect(401);
  assert.equal(blocked.body.message, 'Não autenticado');
  await agent.post('/api/admin/login').send({ password: 'errada' }).expect(401);
  const login = await agent.post('/api/admin/login').send({ password: 'DKZYT_ADMIN' }).expect(200);
  csrf = login.body.csrf;
  assert.equal(typeof csrf, 'string');
  await agent.get('/api/admin/keys').expect(200);
});

test('gera Key com formato e validade e vincula ao primeiro HWID', async () => {
  const created = await agent.post('/api/admin/keys').set('X-CSRF-Token', csrf).send({ duration: '7d' }).expect(201);
  assert.match(created.body.key, /^DKZYT-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
  assert.ok(created.body.expires_at);

  const first = await request(app).post('/api/verify').send({ key: created.body.key, hwid: 'PHONE-001' }).expect(200);
  assert.deepEqual(first.body, {
    status: 'success',
    message: 'Key válida',
    expires_at: created.body.expires_at.slice(0, 10)
  });
  await request(app).post('/api/verify').send({ key: created.body.key, hwid: 'PHONE-002' }).expect(401);
  await request(app).post('/api/verify').send({ key: created.body.key, hwid: 'PHONE-001' }).expect(200);
});

test('bloqueia mutação sem CSRF e desativa Key', async () => {
  const created = await agent.post('/api/admin/keys').set('X-CSRF-Token', csrf).send({ duration: 'lifetime' }).expect(201);
  assert.equal(created.body.expires_at, null);
  await agent.post('/api/admin/keys').send({ duration: '1d' }).expect(403);
  await request(app).post('/api/verify').send({ key: created.body.key, hwid: 'PHONE-003' }).expect(200);
  await agent.patch(`/api/admin/keys/${encodeURIComponent(created.body.key)}/deactivate`).set('X-CSRF-Token', csrf).send({}).expect(200);
  const invalid = await request(app).post('/api/verify').send({ key: created.body.key, hwid: 'PHONE-003' }).expect(401);
  assert.deepEqual(invalid.body, { status: 'error', message: 'Key inválida ou expirada' });
});

test('recusa chaves expiradas e inexistentes com o contrato JSON', async () => {
  const key = 'DKZYT-EXPR-0001';
  await store.insertKey(key, new Date(Date.now() - 86400000).toISOString(), new Date(Date.now() - 1000).toISOString());
  const expired = await request(app).post('/api/verify').send({ key, hwid: 'PHONE-004' }).expect(401);
  assert.deepEqual(expired.body, { status: 'error', message: 'Key inválida ou expirada' });
  await request(app).post('/api/verify').send({ key: 'DKZYT-NOPE-0000', hwid: 'PHONE-004' }).expect(401);
});

test('banco SQLite mantém registros após fechar e reabrir', async () => {
  const key = 'DKZYT-SAVE-0001';
  await store.insertKey(key, new Date().toISOString(), null);
  const reopened = await createDatabase(databasePath);
  const loaded = await reopened.getKey(key);
  assert.equal(loaded.key, key);
  assert.equal(loaded.expires_at, null);
  await reopened.close();
});

test('adaptador @libsql/client executa operações SQLite com arquivo local', async () => {
  const filePath = path.join(tempDir, 'libsql-local.db');
  const libsqlStore = await createDatabase({ url: `file:${filePath}` });
  const key = 'DKZYT-LIBS-0001';
  await libsqlStore.insertKey(key, new Date().toISOString(), null);
  const bound = await libsqlStore.bindHwid(key, 'PHONE-LIBSQL');
  assert.equal(bound.hwid, 'PHONE-LIBSQL');
  assert.equal(await libsqlStore.deactivateKey(key), true);
  await libsqlStore.close();

  const reopened = await createDatabase({ url: `file:${filePath}` });
  const persisted = await reopened.getKey(key);
  assert.equal(Number(persisted.active), 0);
  assert.equal(persisted.hwid, 'PHONE-LIBSQL');
  await reopened.close();
});

test('exclusão remove o registro administrativo', async () => {
  const created = await agent.post('/api/admin/keys').set('X-CSRF-Token', csrf).send({ duration: '1d' }).expect(201);
  await agent.delete(`/api/admin/keys/${encodeURIComponent(created.body.key)}`).set('X-CSRF-Token', csrf).expect(200);
  assert.equal(await store.getKey(created.body.key), null);
});
