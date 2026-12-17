const crypto = require('node:crypto');

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;

function getKek() {
  const key = process.env.PII_KEK_KEY;
  if (!key || !/^[0-9a-fA-F]{64}$/.test(key)) {
    throw new Error('PII_KEK_KEY must be a 64-character hexadecimal key');
  }
  return Buffer.from(key, 'hex');
}

async function wrapDek(dek, kekId) {
  const endpoint = process.env.PII_KMS_ENDPOINT;
  if (endpoint) {
    const response = await fetch(`${endpoint}/encrypt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kek_id: kekId, plaintext: dek.toString('base64') }),
    });
    if (!response.ok) throw new Error(`KMS wrap failed: ${response.status}`);
    const body = await response.json();
    return Buffer.from(body.wrapped_key, 'base64');
  }

  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, getKek(), iv);
  const encrypted = Buffer.concat([cipher.update(dek), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]);
}

async function unwrapDek(wrapped, kekId) {
  const endpoint = process.env.PII_KMS_ENDPOINT;
  if (endpoint) {
    const response = await fetch(`${endpoint}/decrypt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kek_id: kekId, wrapped_key: wrapped.toString('base64') }),
    });
    if (!response.ok) throw new Error(`KMS unwrap failed: ${response.status}`);
    const body = await response.json();
    return Buffer.from(body.plaintext, 'base64');
  }

  const iv = wrapped.subarray(0, IV_LENGTH);
  const tag = wrapped.subarray(IV_LENGTH, IV_LENGTH + 16);
  const encrypted = wrapped.subarray(IV_LENGTH + 16);
  const decipher = crypto.createDecipheriv(ALGORITHM, getKek(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]);
}

async function encryptCode(plaintext) {
  const keyId = process.env.PII_KEK_ID || 'default-kek';
  const dek = crypto.randomBytes(32);
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, dek, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const ciphertext = Buffer.concat([encrypted, cipher.getAuthTag()]);
  const wrappedDek = await wrapDek(dek, keyId);
  const createdAt = Buffer.from(new Date().toISOString()).toString('hex');
  // Match piiCrypto.serializeEncryptedField so application reads use the shared decryptor.
  return `pii:v1:${keyId}:${iv.toString('hex')}:${wrappedDek.toString('hex')}:${ciphertext.toString('hex')}:${createdAt}`;
}

async function decryptCode(payload) {
  const parts = payload.split(':');
  if (parts.length < 6 || parts[0] !== 'pii' || !/^v\d+$/.test(parts[1] || '')) {
    throw new Error('Malformed encrypted cash pickup code');
  }
  const keyId = parts[2];
  const iv = Buffer.from(parts[3], 'hex');
  const wrappedDek = Buffer.from(parts[4], 'hex');
  const ciphertext = Buffer.from(parts[5], 'hex');
  const dek = await unwrapDek(wrappedDek, keyId);
  const decipher = crypto.createDecipheriv(ALGORITHM, dek, iv);
  decipher.setAuthTag(ciphertext.subarray(ciphertext.length - 16));
  return Buffer.concat([
    decipher.update(ciphertext.subarray(0, ciphertext.length - 16)),
    decipher.final(),
  ]).toString('utf8');
}

exports.shorthands = undefined;

exports.up = async (pgm) => {
  const { rows } = await pgm.db.query(
    `SELECT id, redeem_code
       FROM remittance_claims
      WHERE redeem_code IS NOT NULL AND redeem_code NOT LIKE 'pii:v%'`,
  );
  for (const row of rows) {
    await pgm.db.query('UPDATE remittance_claims SET redeem_code = $2 WHERE id = $1', [
      row.id,
      await encryptCode(row.redeem_code),
    ]);
  }
};

exports.down = async (pgm) => {
  const { rows } = await pgm.db.query(
    `SELECT id, redeem_code
       FROM remittance_claims
      WHERE redeem_code LIKE 'pii:v%'`,
  );
  for (const row of rows) {
    await pgm.db.query('UPDATE remittance_claims SET redeem_code = $2 WHERE id = $1', [
      row.id,
      await decryptCode(row.redeem_code),
    ]);
  }
};
