import { untrusted, type LibraryPick } from '@vb/schema';

export type LibraryImage = { png: Buffer; detail: 'low'; caption: string };

/**
 * What a model may see of the picked items, by rights: own → preview, layout, ideas and design.html (structure only,
 * as untrusted data); licensed → preview, layout and ideas; idea-only → layout and ideas.
 */
export async function libraryPayload(
  pick: LibraryPick, read: (itemId: string, file: string) => Promise<Buffer | null>,
): Promise<{ text: string; images: LibraryImage[] }> {
  if (!pick.enabled || !pick.items.length) return { text: '', images: [] };
  const blocks: string[] = [];
  const images: LibraryImage[] = [];
  for (const { item, closeness } of pick.items) {
    const lines = [
      `### ${item.id} (${item.kind}, ${item.category}, closeness: ${closeness})`,
      `Good for: ${item.tags.goodFor.join(', ') || '-'}. Style: ${item.tags.style.join(', ') || '-'}.`,
      `Ideas: ${item.ideas.map((i) => `"${i}"`).join('; ') || '-'}`,
      ...(item.archetype ? [`Archetype: ${item.archetype}.`] : []),
      ...(item.whyItWorks?.length ? [`Why it works: ${item.whyItWorks.join('; ')}`] : []),
      `Layout (${item.layout.density} density; colour roles: ${item.layout.colourRoles.join(', ') || '-'}):`,
      ...item.layout.zones.map((z) => `- ${z.role} at [${z.area.join(', ')}]${z.emphasis ? ` (${z.emphasis})` : ''}`),
    ];
    if ((item.rights === 'own' || item.rights === 'licensed') && item.preview) {
      const png = await read(item.id, item.preview);
      if (png) {
        images.push({ png, detail: 'low', caption: `Library item ${item.id}` });
        lines.push(`Preview: image "Library item ${item.id}".`);
      }
    }
    if (item.rights === 'own' && item.html) {
      const html = await read(item.id, item.html);
      if (html) lines.push('HTML (structure only; never reuse its text, numbers or images):', untrusted(html.toString('utf8'), `library-${item.id}`));
    }
    blocks.push(lines.join('\n'));
  }
  return { text: blocks.join('\n\n'), images };
}
