import { encryptSecret, isEncrypted } from '../../shared/security/secrets';

type StoredTokens = { id: string; accessToken: string; refreshToken: string | null };

type TokenDb = {
  linkedInConnection: {
    findMany(args: {
      select: { id: true; accessToken: true; refreshToken: true };
    }): PromiseLike<StoredTokens[]>;
    updateMany(args: {
      where: { id: string; accessToken: string };
      data: { accessToken: string; refreshToken: string | null };
    }): PromiseLike<{ count: number }>;
  };
};

/** Encrypts LinkedIn tokens stored as plain text by earlier versions. Returns how many rows changed. */
export async function encryptStoredTokens(db: TokenDb, key: Buffer): Promise<number> {
  const rows = await db.linkedInConnection.findMany({
    select: { id: true, accessToken: true, refreshToken: true },
  });
  const encrypt = (value: string) => (isEncrypted(value) ? value : encryptSecret(value, key));

  let changed = 0;
  for (const { id, accessToken, refreshToken } of rows) {
    if (isEncrypted(accessToken) && (!refreshToken || isEncrypted(refreshToken))) continue;
    // Matching the old token keeps a reconnect that happens at the same moment.
    const { count } = await db.linkedInConnection.updateMany({
      where: { id, accessToken },
      data: { accessToken: encrypt(accessToken), refreshToken: refreshToken && encrypt(refreshToken) },
    });
    changed += count;
  }
  return changed;
}
