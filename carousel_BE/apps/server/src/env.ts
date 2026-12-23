import { resolve } from 'node:path';
import { loadDotEnv } from '@vb/templates';

export type ServerEnv = { workspace: string; host: '127.0.0.1'; port: number };

/** Reads `.env` (if present) and returns the server settings. The server binds to 127.0.0.1 only. */
export function loadEnv(cwd = process.cwd()): ServerEnv {
  loadDotEnv(cwd);
  return {
    workspace: resolve(cwd, process.env.VB_WORKSPACE || './workspace'),
    host: '127.0.0.1',
    port: Number(process.env.VB_PORT || 5520),
  };
}
