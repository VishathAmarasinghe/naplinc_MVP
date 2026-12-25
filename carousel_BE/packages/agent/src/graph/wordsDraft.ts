import type { Storage } from '@vb/store';
import { z } from 'zod';

/**
 * What the user changed in the words before they approved them (docs/carousel-frontend-plan.md 5.8). It is kept while they
 * type, so a closed tab loses nothing. It belongs to one version of the words: when the content agent writes a new one, it is over.
 */
export const CopyEditsSchema = z.array(z.object({ id: z.string().min(1).max(40), text: z.string().max(400) }).strict()).max(200);
export const WordsDraftSchema = z.object({ version: z.number().int().min(1), edits: CopyEditsSchema }).strict();
export type WordsDraft = z.infer<typeof WordsDraftSchema>;

const fileOf = (runId: string) => `runs/${runId}/words-draft.json`;
export const saveWordsDraft = (store: Storage, projectId: string, runId: string, draft: WordsDraft) => store.writeProjectFile(projectId, fileOf(runId), JSON.stringify(draft));
export async function wordsDraft(store: Storage, projectId: string, runId: string, version: number): Promise<WordsDraft | null> {
  const buf = await store.readProjectFile(projectId, fileOf(runId));
  if (!buf) return null;
  try { const d = WordsDraftSchema.safeParse(JSON.parse(buf.toString('utf8'))).data; return d?.version === version ? d : null; } catch { return null; }
}
