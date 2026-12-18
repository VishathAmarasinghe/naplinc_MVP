import { isAbsolute, relative, resolve, sep } from 'node:path';
import { PathError } from './storage.ts';

export const PROJECT_ID_RE = /^[a-z0-9-]{1,64}$/;

export function assertProjectId(id: string): void {
  if (typeof id !== 'string' || !PROJECT_ID_RE.test(id)) throw new PathError(`invalid project id "${id}"`);
}

/** Absolute path of `rel` inside `base`; throws PathError when it would leave `base`. */
export function inside(base: string, rel: string): string {
  if (typeof rel !== 'string' || rel === '' || rel.includes('\0') || isAbsolute(rel)) throw new PathError(`invalid path "${rel}"`);
  const abs = resolve(base, rel);
  const back = relative(base, abs);
  if (back === '' || back.startsWith('..' + sep) || back === '..' || isAbsolute(back)) throw new PathError(`path "${rel}" leaves its folder`);
  return abs;
}

export function slug(name: string): string {
  const s = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50).replace(/-+$/, '');
  return s || 'project';
}

export const versionFile = (n: number) => `${String(n).padStart(4, '0')}.json`;
export const versionMetaFile = (n: number) => `${String(n).padStart(4, '0')}.meta.json`;
