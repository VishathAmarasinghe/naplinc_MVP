import { FILE_MAX_BYTES, FILE_MAX_PAGES, SOURCE_MAX_CHARS, type Source } from '@vb/schema';
import { limitParagraphs, splitParagraphs } from './paragraphs.ts';

/** A document as a source, uploaded or found on the web: a PDF, plain text or Markdown, read to numbered paragraphs. */

export type FileReason = 'too_large' | 'unsupported' | 'corrupt' | 'no_text' | 'locked' | 'too_many_pages';
export const FILE_MESSAGES: Record<FileReason, string> = {
  too_large: `The file is larger than ${FILE_MAX_BYTES / 1024 / 1024} MB. Upload a smaller one, or paste the part that matters.`,
  unsupported: 'Only PDF, plain text and Markdown files can be read.',
  corrupt: 'The file could not be opened. Save it again, or paste its text.',
  no_text: 'There is no text to read in this file. If it is a scan, paste its text instead.',
  locked: 'The PDF is protected with a password. Remove it, or paste its text.',
  too_many_pages: `The PDF has more than ${FILE_MAX_PAGES} pages. Upload the pages that matter.`,
};
export class FileError extends Error {
  override name = 'FileError';
  constructor(readonly reason: FileReason) { super(FILE_MESSAGES[reason]); }
}

export type ReadFile = { type: 'pdf' | 'text'; title?: string; paragraphs: Source['paragraphs']; pages: number | null; truncated: boolean };

const MIN_CHARS = 20;
/** A PDF often has no blank line between its paragraphs: a longer run of text is cut at sentences, so quotes have an address. */
const PARAGRAPH_MAX = 600;

function shorter(text: string): string[] {
  if (text.length <= PARAGRAPH_MAX) return [text];
  const out: string[] = [];
  let at = '';
  for (const s of text.split(/(?<=[.!?])\s+/)) {
    if (at && at.length + s.length > PARAGRAPH_MAX) { out.push(at); at = ''; }
    at = at ? `${at} ${s}` : s;
  }
  return at ? [...out, at] : out;
}

/** The title a PDF carries is often its file name or a leftover of the program that made it. */
const goodTitle = (t: unknown): t is string => typeof t === 'string' && t.trim().split(/\s+/).length >= 3 && !/untitled|microsoft|\.\w{2,5}$/i.test(t.trim());

async function readPdf(data: Buffer, maxPages: number): Promise<{ pages: string[]; title?: string }> {
  // Loaded when the first PDF arrives: it is large.
  const { extractText, getDocumentProxy, getMeta } = await import('unpdf');
  try {
    const pdf = await getDocumentProxy(new Uint8Array(data));
    try {
      if (pdf.numPages > maxPages) throw new FileError('too_many_pages');
      const title: unknown = (await getMeta(pdf).catch(() => null))?.info?.['Title'];
      return { pages: (await extractText(pdf, { mergePages: false })).text, ...(goodTitle(title) ? { title: title.trim() } : {}) };
    } finally { await pdf.loadingTask.destroy(); }
  } catch (err) {
    if (err instanceof FileError) throw err;
    throw new FileError((err as Error).name === 'PasswordException' ? 'locked' : 'corrupt');
  }
}

function plainText(data: Buffer): string {
  let text: string;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(data); } catch { throw new FileError('unsupported'); }
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u0008\u000E-\u001F]/.test(text)) throw new FileError('unsupported');
  return text;
}

/** What the file is comes from its content; its name and the browser's type can say anything. */
export async function readFile(data: Buffer, max: { pages?: number; chars?: number } = {}): Promise<ReadFile> {
  if (data.length > FILE_MAX_BYTES) throw new FileError('too_large');
  const pdf = data.subarray(0, 1024).includes('%PDF-');
  const read = pdf ? await readPdf(data, max.pages ?? FILE_MAX_PAGES) : null;
  const pages = read?.pages ?? null;
  const text = pages ? pages.map((p) => p.replace(/(\p{L})-\n(\p{Ll})/gu, '$1$2')).join('\n\n') : plainText(data);
  const split = splitParagraphs(text).flatMap((p) => shorter(p.text)).map((t, i) => ({ id: `p${i + 1}`, text: t }));
  if (split.reduce((n, p) => n + p.text.length, 0) < MIN_CHARS) throw new FileError('no_text');
  return { type: pdf ? 'pdf' : 'text', ...(read?.title ? { title: read.title } : {}), pages: pages?.length ?? null, ...limitParagraphs(split, max.chars ?? SOURCE_MAX_CHARS) };
}
