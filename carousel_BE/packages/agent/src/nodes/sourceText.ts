import { untrusted, type Source } from '@vb/schema';

/** Sources as numbered paragraphs inside <untrusted_source> tags, one block per source. */
export function sourcesForPrompt(sources: Source[]): string {
  return sources.map((s) => {
    const about = [s.kind, s.label, s.title, s.publisher, s.publishedAt?.slice(0, 10), s.url, s.kind === 'web' ? 'only the passages that were used' : s.truncated ? 'only the first part' : undefined].filter(Boolean).join(' · ');
    return `Source ${s.id} (${about}):\n${untrusted(s.paragraphs.map((p) => `[${p.id}] ${p.text}`).join('\n'), s.id)}`;
  }).join('\n\n');
}
