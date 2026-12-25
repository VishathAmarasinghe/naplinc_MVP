import { tokensCss } from '@vb/renderer';
import { pageFonts, resolveFonts } from '@vb/schema';
import { addText, addTextGroup, type TextKind } from '../editor/add.ts';
import { useFontsOf } from '../editor/preview-fonts.ts';
import { pageNow, tokensNow, useEditor } from '../editor/store.ts';
import { TEXT_GROUPS, type TextGroup } from '../editor/text-groups.ts';
import { PanelTitle } from './controls.tsx';
import { FontPairs } from './FontsPanel.tsx';

const KINDS: { kind: TextKind; name: string; role: 'heading' | 'secondary' | 'body'; look: string }[] = [
  { kind: 'title', name: 'Add a title', role: 'heading', look: 'text-2xl leading-tight' },
  { kind: 'subtitle', name: 'Add a subtitle', role: 'secondary', look: 'text-lg leading-tight' },
  { kind: 'body', name: 'Add body text', role: 'body', look: 'text-sm' },
];

/** New words, in the fonts and colours of the post. */
export function TextPanel() {
  const design = useEditor((s) => s.view!.design);
  const brand = useEditor((s) => s.loaded!.brand);
  useEditor((s) => s.pageId);
  const fonts = resolveFonts(pageFonts(design, pageNow() ?? undefined), brand);
  useFontsOf(Object.values(fonts));
  const face = (role: keyof typeof fonts) => ({ fontFamily: `'${fonts[role].family}'`, fontWeight: fonts[role].weight });
  return (
    <section aria-label="Add text" className="space-y-6">
      <div className="space-y-2">
        {KINDS.map(({ kind, name, role, look }) => <button key={kind} type="button" onClick={() => addText(kind)} style={face(role)} className={`w-full rounded-lg border border-border px-3 py-2.5 text-left outline-none hover:border-primary focus-visible:ring-3 focus-visible:ring-ring/50 ${look}`}>{name}</button>)}
      </div>
      <div className="space-y-2">
        <PanelTitle>Ready groups</PanelTitle>
        <div className="grid grid-cols-2 gap-2">
          {TEXT_GROUPS.map((g) => <button key={g.slug} type="button" title={g.name} aria-label={g.name} onClick={() => addTextGroup(g)} className="overflow-hidden rounded-lg border border-border outline-none hover:border-primary focus-visible:ring-3 focus-visible:ring-ring/50"><GroupPicture group={g} face={face} /></button>)}
        </div>
      </div>
      <div className="space-y-2">
        <PanelTitle>Fonts that go together</PanelTitle>
        <FontPairs first={6} />
      </div>
    </section>
  );
}

const color = (v: string) => v.replace(/\$([a-z][\w-]*)/g, 'var(--$1)');
const camel = (style: Record<string, string>) => Object.fromEntries(Object.entries(style).map(([k, v]) => [k.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase()), color(v)]));
/** On the background colour of the post, as it will look there. */
function GroupPicture({ group: g, face }: { group: TextGroup; face: (role: 'heading' | 'secondary' | 'body' | 'accent') => React.CSSProperties }) {
  const vars = Object.fromEntries(tokensCss(tokensNow()).split(';').filter(Boolean).map((x) => { const at = x.indexOf(':'); return [x.slice(0, at).trim(), x.slice(at + 1).trim()]; }));
  return (
    <span className="flex aspect-4/3 w-full items-center justify-center overflow-hidden bg-(--bg) text-left" style={vars as React.CSSProperties}>
      <span aria-hidden className="flex shrink-0 flex-col" style={{ width: g.w, gap: g.gap, zoom: 118 / g.w, ...camel(g.box ?? {}) }}>
        {g.lines.map((l) => <span key={l.name} className="block whitespace-pre-line" style={{ ...face(l.font), fontSize: l.size, lineHeight: l.size > 60 ? 1.08 : 1.35, color: color(l.color ?? '$ink'), ...camel(l.style ?? {}) }}>{l.list ? l.text.split('\n').map((t) => `• ${t}`).join('\n') : l.text}</span>)}
      </span>
    </span>
  );
}
