const crypto = require('node:crypto');

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const DURATIONS = Object.freeze({ '1d': 1, '7d': 7, '30d': 30, lifetime: null });
const INVALID_MESSAGE = 'Key inválida ou expirada';

function generateKey() {
  const group = () => Array.from({ length: 4 }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join('');
  return `DKZYT-${group()}-${group()}`;
}

async function createLicense(store, duration, now = new Date()) {
  if (!Object.prototype.hasOwnProperty.call(DURATIONS, duration)) {
    const err = new Error('Duração inválida.');
    err.statusCode = 400;
    throw err;
  }
  const createdAt = now.toISOString();
  const days = DURATIONS[duration];
  const expiresAt = days === null ? null : new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString();

  for (let attempts = 0; attempts < 5; attempts += 1) {
    const key = generateKey();
    try {
      return await store.insertKey(key, createdAt, expiresAt);
    } catch (err) {
      if (!String(err.message).toLowerCase().includes('unique')) throw err;
    }
  }
  throw new Error('Não foi possível gerar uma Key única.');
}

async function verifyLicense(store, rawKey, rawHwid, now = new Date()) {
  if (typeof rawKey !== 'string' || typeof rawHwid !== 'string') return { valid: false };
  const key = rawKey.trim().toUpperCase();
  const hwid = rawHwid.trim();
  if (!/^DKZYT-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(key) || hwid.length < 1 || hwid.length > 256) {
    return { valid: false };
  }

  const record = await store.getKey(key);
  if (!record || Number(record.active) !== 1) return { valid: false };
  if (record.expires_at && new Date(record.expires_at).getTime() <= now.getTime()) return { valid: false };
  if (record.hwid && record.hwid !== hwid) return { valid: false };

  const boundRecord = record.hwid ? record : await store.bindHwid(key, hwid);
  if (!boundRecord || boundRecord.hwid !== hwid) return { valid: false };
  return {
    valid: true,
    expiresAt: boundRecord.expires_at ? boundRecord.expires_at.slice(0, 10) : null
  };
}

module.exports = { DURATIONS, INVALID_MESSAGE, createLicense, generateKey, verifyLicense };
