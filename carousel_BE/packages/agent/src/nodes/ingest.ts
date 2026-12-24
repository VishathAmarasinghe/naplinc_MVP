import type { LookChoices, Source } from '@vb/schema';
import type { Runtime } from '../runtime.ts';
import { fetchPage, type FetchOptions } from '../sources/fetchSource.ts';
import { splitParagraphs } from '../sources/paragraphs.ts';
import { uploadedSource } from '../sources/uploads.ts';

export type RunInput = {
  kind: 'notes' | 'link' | 'idea'; text?: string; url?: string; /** How many slides, when the user said so. */ slides?: number;
  /** Platform slug from workspace/platforms.json (default linkedin). */
  platform?: string;
  /** `file`: the id of an uploaded document. */
  extraSources?: { kind: 'notes' | 'link' | 'file'; text?: string; url?: string; file?: string; label?: string }[];
  /** Web search: when the agent needs it (default), or never. */
  research?: 'auto' | 'off';
  /** What the user decided about the look: templates, colours, fonts, name, handle, logo. */
  look?: LookChoices;
};

type Part = { kind: 'notes' | 'link' | 'idea' | 'file'; text?: string; url?: string; file?: string; label?: string };

/**
 * The main input plus extra sources become Source[] (ids s1, s2, …; role unknown: the content agent says what each is).
 * Writes source/notes.md, source/fetched.html (raw pages) and source/source.json. A link failure throws FetchError.
 */
export async function ingest(rt: Runtime, input: RunInput, ids: { projectId: string; runId: string }, opts: FetchOptions = {}): Promise<Source[]> {
  const parts: Part[] = [{ kind: input.kind, text: input.text, url: input.url }, ...(input.extraSources ?? [])];
  const sources: Source[] = [];
  const notes: string[] = [];
  const raws: string[] = [];
  for (const [i, part] of parts.entries()) {
    const id = `s${i + 1}`;
    if (part.kind === 'link') {
      const { source, raw } = await fetchPage(part.url ?? '', opts);
      sources.push({ ...source, id, ...(part.label ? { label: part.label } : {}) });
      raws.push(raw);
    } else if (part.kind === 'file') {
      const source = await uploadedSource(rt.store, ids.projectId, part.file ?? '');
      if (!source) throw new Error(`There is no uploaded file "${part.file ?? ''}"`);
      sources.push({ ...source, id });
    } else {
      const text = part.text ?? '';
      sources.push({ id, kind: part.kind, role: 'unknown', ...(part.label ? { label: part.label } : {}), paragraphs: splitParagraphs(text) });
      notes.push(text.trim());
    }
  }
  if (notes.length) await rt.store.writeProjectFile(ids.projectId, 'source/notes.md', notes.join('\n\n---\n\n') + '\n');
  if (raws.length) await rt.store.writeProjectFile(ids.projectId, 'source/fetched.html', raws.join('\n<!-- next source -->\n'));
  await rt.store.writeProjectFile(ids.projectId, 'source/source.json', JSON.stringify(sources, null, 2));
  return sources;
}
