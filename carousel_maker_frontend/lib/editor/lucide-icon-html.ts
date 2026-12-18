import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { dynamicIconImports, type IconName } from 'lucide-react/dynamic';

const htmlCache = new Map<IconName, string>();

/** Inline Lucide icon HTML for contenteditable fields (loads icon module on demand). */
export async function buildLucideIconHtml(name: IconName, size = 16): Promise<string> {
  const cached = htmlCache.get(name);
  if (cached) return cached;

  const loader = dynamicIconImports[name];
  if (!loader) {
    return `<span class="slide-inline-icon inline-flex align-middle" data-lucide-icon="${name}" contenteditable="false"></span>&#8203;`;
  }

  const mod = await loader();
  const LucideIcon = mod.default;
  const svg = renderToStaticMarkup(
    createElement(LucideIcon, {
      size,
      className: 'size-4 shrink-0',
      'aria-hidden': true,
    })
  );

  const html = `<span class="slide-inline-icon inline-flex align-middle" data-lucide-icon="${name}" contenteditable="false">${svg}</span>&#8203;`;
  htmlCache.set(name, html);
  return html;
}
