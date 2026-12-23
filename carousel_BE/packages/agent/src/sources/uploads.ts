import { randomBytes } from 'node:crypto';
import type { Storage } from '@vb/store';
import type { Source } from '@vb/schema';
import { readFile, type ReadFile } from './readFile.ts';

/** Uploaded documents of a project: uploads/<id>.pdf|.txt as it came, and uploads/<id>.json as it was read. */

type Upload = Pick<ReadFile, 'paragraphs' | 'truncated'> & { id: string; name: string };
/** What the app shows after an upload; `id` goes with the next message. */
export type UploadedFile = { id: string; name: string; type: ReadFile['type']; pages: number | null; words: number; truncated: boolean };

export const FILE_ID = /^file-[0-9a-f]{12}$/;
const NAME_MAX = 80;
const cleanName = (name: string) => name.replace(/^.*[\\/]/, '').replace(/[\p{Cc}<>]/gu, '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX) || 'Your file';

/** Reads and saves a document. Throws FileError with a message for the user. */
export async function saveUpload(store: Storage, projectId: string, name: string, data: Buffer): Promise<UploadedFile> {
  const read = await readFile(data);
  const id = `file-${randomBytes(6).toString('hex')}`;
  const upload: Upload = { id, name: cleanName(name), paragraphs: read.paragraphs, truncated: read.truncated };
  await store.writeProjectFile(projectId, `uploads/${id}.${read.type === 'pdf' ? 'pdf' : 'txt'}`, data);
  await store.writeProjectFile(projectId, `uploads/${id}.json`, JSON.stringify(upload, null, 2));
  return { id, name: upload.name, type: read.type, pages: read.pages, truncated: read.truncated, words: read.paragraphs.reduce((n, p) => n + p.text.split(/\s+/).length, 0) };
}

/** An uploaded document as a source, or null when the project has no such file. */
export async function uploadedSource(store: Storage, projectId: string, id: string): Promise<Omit<Source, 'id'> | null> {
  const buf = FILE_ID.test(id) ? await store.readProjectFile(projectId, `uploads/${id}.json`) : null;
  if (!buf) return null;
  const u = JSON.parse(buf.toString('utf8')) as Upload;
  return { kind: 'file', role: 'unknown', label: u.name, paragraphs: u.paragraphs, ...(u.truncated ? { truncated: true as const } : {}) };
}
