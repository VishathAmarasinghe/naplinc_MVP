import { execSync } from 'child_process';
import path from 'path';

/**
 * Resolves the backend package root (directory that contains `prisma/` and `package.json`).
 * Works for both `ts-node-dev` (`src/...`) and compiled `node dist/...` (`dist/...`).
 */
function getBackendRoot(): string {
  return path.resolve(__dirname, '..', '..', '..');
}

/**
 * Applies `schema.prisma` to the database using `prisma db push` so the DB stays aligned on every process start.
 * Set `SKIP_DB_PUSH_ON_START=true` to disable (e.g. when migrations are managed externally).
 */
export function syncSchemaOnBoot(): void {
  if (process.env.SKIP_DB_PUSH_ON_START === 'true') {
    console.log('[Database] SKIP_DB_PUSH_ON_START=true — skipping Prisma db push.');
    return;
  }

  const cwd = getBackendRoot();
  console.log('[Database] Syncing schema with prisma db push...');

  try {
    execSync('npx prisma db push --skip-generate', {
      cwd,
      stdio: 'inherit',
      env: process.env,
    });
    console.log('[Database] Schema sync finished.');
  } catch {
    console.error(
      '[Database] prisma db push failed. Check DATABASE_URL and schema.prisma, or set SKIP_DB_PUSH_ON_START=true to start without syncing.'
    );
    process.exit(1);
  }
}
