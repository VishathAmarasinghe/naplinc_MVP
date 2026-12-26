import crypto from 'crypto';

const VERSION = 'v1';
const IV_BYTES = 12;
const TAG_BYTES = 16;
const KEY_BYTES = 32;
const MIN_JWT_SECRET_LENGTH = 32;

/** The stored value cannot be read: damaged, or encrypted with another key. */
export class SecretUnreadableError extends Error {
  constructor() {
    super('Stored secret cannot be read');
    this.name = 'SecretUnreadableError';
  }
}

/** AES-256-GCM. Result: `v1:<iv>:<tag>:<data>`, parts in base64. */
export function encryptSecret(plain: string, key: Buffer): string {
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv, { authTagLength: TAG_BYTES });
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return [VERSION, ...[iv, cipher.getAuthTag(), data].map((part) => part.toString('base64'))].join(':');
}

export function decryptSecret(stored: string, key: Buffer): string {
  try {
    const [version, iv, tag, data] = stored.split(':');
    if (version !== VERSION) throw new Error('Unknown format');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64'), {
      authTagLength: TAG_BYTES,
    });
    decipher.setAuthTag(Buffer.from(tag, 'base64'));
    return Buffer.concat([decipher.update(Buffer.from(data, 'base64')), decipher.final()]).toString('utf8');
  } catch {
    throw new SecretUnreadableError();
  }
}

export function isEncrypted(value: string): boolean {
  return value.startsWith(`${VERSION}:`);
}

export function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

/** Outside production a missing key is derived from the JWT secret, so nothing has to be set up. */
export function readEncryptionKey(env: NodeJS.ProcessEnv): Buffer {
  const raw = env.TOKEN_ENCRYPTION_KEY?.trim();
  if (!raw) {
    if (env.NODE_ENV === 'production') {
      throw new Error('TOKEN_ENCRYPTION_KEY is missing. Set it to 32 random bytes in base64.');
    }
    return Buffer.from(sha256(env.JWT_SECRET || 'fallback_secret'), 'hex');
  }
  const key = Buffer.from(raw, 'base64');
  if (key.length !== KEY_BYTES) {
    throw new Error('TOKEN_ENCRYPTION_KEY must be 32 bytes in base64.');
  }
  return key;
}

/** Stops the start in production when a secret is missing or too weak. Never prints a value. */
export function assertProductionSecrets(env: NodeJS.ProcessEnv): void {
  if (env.NODE_ENV !== 'production') return;
  if ((env.JWT_SECRET ?? '').length < MIN_JWT_SECRET_LENGTH) {
    throw new Error(`JWT_SECRET must be set to at least ${MIN_JWT_SECRET_LENGTH} characters in production.`);
  }
  readEncryptionKey(env);
}
