import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseEnv } from 'node:util';

export type IndexSettings = {
  /** The catalog; the template folders are beside it. */
  catalog: string;
  qdrantUrl: string; qdrantKey?: string; collection: string;
  openaiKey?: string; embeddingModel: string;
  /** Sync when a template file is saved. */
  watch: boolean;
};

/**
 * Read `.env` into the environment. OPENAI_ENV_FILE may name another project's env file: only its OPENAI_API_KEY is taken,
 * so one key lives in one place.
 */
export function loadDotEnv(cwd: string): void {
  const file = resolve(cwd, '.env');
  if (existsSync(file)) process.loadEnvFile(file);
  const shared = process.env.OPENAI_ENV_FILE;
  if (process.env.OPENAI_API_KEY || !shared) return;
  const from = resolve(cwd, shared);
  if (!existsSync(from)) { console.warn(`[env] OPENAI_ENV_FILE: ${from} does not exist`); return; }
  const key = parseEnv(readFileSync(from, 'utf8')).OPENAI_API_KEY;
  if (key) process.env.OPENAI_API_KEY = key;
}

export function indexSettings(cwd: string, env: NodeJS.ProcessEnv = process.env): IndexSettings {
  return {
    catalog: resolve(cwd, env.POST_TEMPLATE_CATALOG || './templates/catalog.json'),
    qdrantUrl: (env.QDRANT_URL || 'http://127.0.0.1:6333').replace(/\/+$/, ''),
    ...(env.QDRANT_API_KEY ? { qdrantKey: env.QDRANT_API_KEY } : {}),
    collection: env.POST_TEMPLATE_COLLECTION || 'post_templates',
    ...(env.OPENAI_API_KEY ? { openaiKey: env.OPENAI_API_KEY } : {}),
    embeddingModel: env.EMBEDDING_MODEL || 'text-embedding-3-small',
    watch: env.TEMPLATE_WATCH ? env.TEMPLATE_WATCH === 'true' : env.NODE_ENV !== 'production',
  };
}
