import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { encryptStoredTokens } from '../../modules/connectedAccounts/encryptStoredTokens';
import {
  SecretUnreadableError,
  assertProductionSecrets,
  decryptSecret,
  encryptSecret,
  isEncrypted,
  readEncryptionKey,
  sha256,
} from './secrets';

const key = crypto.randomBytes(32);
const keyText = key.toString('base64');
const jwt = 'x'.repeat(32);

// Encrypt and decrypt
const a = encryptSecret('token-ü', key);
assert.equal(decryptSecret(a, key), 'token-ü');
assert.notEqual(a, encryptSecret('token-ü', key));
assert.ok(!a.includes('token'));
assert.ok(isEncrypted(a));
assert.ok(!isEncrypted('AQXplain'));
assert.throws(() => decryptSecret(a, crypto.randomBytes(32)), SecretUnreadableError);
assert.throws(() => decryptSecret(a.slice(0, -4) + 'AAAA', key), SecretUnreadableError);
assert.throws(() => decryptSecret('plain', key), SecretUnreadableError);
assert.throws(() => decryptSecret('v1:only', key), SecretUnreadableError);

// A shortened tag must not weaken the check
const [version, iv, tag, data] = a.split(':');
const shortTag = Buffer.from(tag, 'base64').subarray(0, 4).toString('base64');
assert.throws(() => decryptSecret([version, iv, shortTag, data].join(':'), key), SecretUnreadableError);

// Production needs real secrets, and the message never shows the value
assert.throws(() => assertProductionSecrets({ NODE_ENV: 'production' }), /JWT_SECRET/);
assert.throws(
  () => assertProductionSecrets({ NODE_ENV: 'production', JWT_SECRET: 'short-secret' }),
  (error: Error) => /JWT_SECRET/.test(error.message) && !error.message.includes('short-secret')
);
assert.throws(() => assertProductionSecrets({ NODE_ENV: 'production', JWT_SECRET: jwt }), /TOKEN_ENCRYPTION_KEY/);
assert.throws(
  () => assertProductionSecrets({ NODE_ENV: 'production', JWT_SECRET: jwt, TOKEN_ENCRYPTION_KEY: 'c2hvcnQ=' }),
  (error: Error) => /TOKEN_ENCRYPTION_KEY/.test(error.message) && !error.message.includes('c2hvcnQ=')
);
assert.doesNotThrow(() =>
  assertProductionSecrets({ NODE_ENV: 'production', JWT_SECRET: jwt, TOKEN_ENCRYPTION_KEY: keyText })
);
assert.doesNotThrow(() => assertProductionSecrets({ NODE_ENV: 'development' }));

// The key
assert.deepEqual(readEncryptionKey({ TOKEN_ENCRYPTION_KEY: keyText }), key);
assert.equal(readEncryptionKey({ JWT_SECRET: 'dev' }).toString('hex'), sha256('dev'));
assert.throws(() => readEncryptionKey({ TOKEN_ENCRYPTION_KEY: 'c2hvcnQ=' }), /TOKEN_ENCRYPTION_KEY/);

// Tokens stored before encryption existed
async function testStoredTokens() {
  const rows = [
    { id: 'plain', accessToken: 'old-access', refreshToken: 'old-refresh' as string | null },
    { id: 'encrypted', accessToken: a, refreshToken: null as string | null },
  ];
  const db = {
    linkedInConnection: {
      findMany: async () => rows.map((row) => ({ ...row })),
      updateMany: async ({ where, data }: any) => {
        const row = rows.find((r) => r.id === where.id && r.accessToken === where.accessToken);
        if (row) Object.assign(row, data);
        return { count: row ? 1 : 0 };
      },
    },
  };
  assert.equal(await encryptStoredTokens(db, key), 1);
  assert.equal(await encryptStoredTokens(db, key), 0);
  assert.equal(decryptSecret(rows[0].accessToken, key), 'old-access');
  assert.equal(decryptSecret(rows[0].refreshToken!, key), 'old-refresh');
  assert.equal(rows[1].accessToken, a);
}

testStoredTokens()
  .then(() => console.log('secrets.spec: ok'))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
