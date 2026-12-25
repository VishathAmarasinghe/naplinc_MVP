import { backgroundOps, onTop, readyPattern, readyTexture, withColor, withGradient, withPattern, withPicture, withTexture } from '@vb/ops';
import { BackgroundArgsSchema, GRADIENTS, type BackgroundArgs, type BackgroundLayer, type Color, type Gradient } from '@vb/schema';
import { layerText } from '../prompts/layerText.ts';
import { askedFor } from './asked.ts';
import { pagesOf, slideNames, told } from './told.ts';
import { textOutput, type AgentTool } from './types.ts';

const given = <T extends Record<string, unknown>>(o: T): { [K in keyof T]?: NonNullable<T[K]> } => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined)) as { [K in keyof T]?: NonNullable<T[K]> };
const find = <T extends BackgroundLayer['type']>(layers: BackgroundLayer[], type: T) => layers.find((l) => l.type === type) as Extract<BackgroundLayer, { type: T }> | undefined;

/** One slide's layers with what was asked for. What is not named stays as it is. */
export function changeGround(was: BackgroundLayer[], a: BackgroundArgs): BackgroundLayer[] {
  let layers = was;
  if (a.color) layers = withColor(layers, a.color as Color);
  if (a.gradient) {
    const { name, strength, from, to, angle, shape } = a.gradient;
    const ready = GRADIENTS.find((g) => g.slug === name)?.layer ?? find(layers, 'gradient') ?? { type: 'gradient', angle: 180, from: '$bg', to: '$panel' };
    layers = withGradient(layers, name === 'none' ? null : { ...ready, ...given({ from, to, angle, shape, opacity: strength }) } as Gradient);
  }
  if (a.texture) {
    const { name, color, strength, size } = a.texture;
    const now = find(layers, 'texture');
    layers = withTexture(layers, name === 'none' || (!name && !now) ? null : { ...(name ? readyTexture(name) : now!), ...given({ color: color as Color | null, opacity: strength, scale: size }) });
  }
  if (a.pattern) {
    const { name, color, strength, size, angle, fade } = a.pattern;
    const now = find(layers, 'pattern');
    if (name === 'none' || name || now) {
      const { fade: had, ...rest } = name && name !== 'none' ? readyPattern(name, now) : now ?? readyPattern('grid');
      const next = fade === 'none' ? undefined : fade ?? had;
      layers = withPattern(layers, name === 'none' ? null : { ...rest, ...given({ color: color as Color | null, opacity: strength, scale: size, angle }), ...(next ? { fade: next } : {}) });
    }
  }
  if (a.picture) {
    const { asset, cover, coverStrength, focusX, focusY } = a.picture;
    const [now, over] = [find(layers, 'image'), find(layers, 'overlay')];
    const id = asset ?? now?.asset;
    layers = withPicture(layers, asset === 'none' || !id ? null : id, {
      ...(asset && asset !== now?.asset ? {} : given({ color: over?.color, opacity: over?.opacity, focus: now?.focus })),
      ...given({ color: cover as Color | null, opacity: coverStrength }), ...(focusX !== null || focusY !== null ? { focus: { x: focusX ?? now?.focus.x ?? 0.5, y: focusY ?? now?.focus.y ?? 0.5 } } : {}),
    });
  }
  return a.onTop ? onTop(layers, a.onTop === 'picture' ? 'image' : a.onTop) : layers;
}

export const backgroundTool: AgentTool<BackgroundArgs> = {
  name: 'background',
  description: 'Change what is behind the slides: colour, gradient, pattern, texture or a picture, with strength, size and fade. Only what you name changes. For the colours of the whole carousel use restyle.',
  schema: BackgroundArgsSchema,
  label: (a) => a.summary || 'Changing the background',
  async run(args, s) {
    const before = s.draft.design;
    const on = pagesOf(before, args.pageIds);
    if ('why' in on) return textOutput(`Nothing was changed. ${on.why}`);
    const asset = args.picture?.asset;
    if (asset && asset !== 'none' && !(await s.rt.store.listAssets(s.projectId))[asset]) return textOutput(`Nothing was changed. There is no picture "${asset}". Use the id of a picture the user sent, or of one that is on the slides.`);
    const wish = askedFor(args.asked, s.message);
    const ops = on.ids.flatMap((pageId) => backgroundOps(before, (layers) => changeGround(layers, args), { pageId }));
    const out = s.draft.apply(ops, wish.asked ? () => true : undefined);
    const first = s.draft.design.pages.find((p) => p.id === on.ids[0])!;
    return textOutput(await told(s, before, out, wish.note, out.applied.length ? [`Changed behind ${slideNames(before, on.ids)}. Behind ${first.id} is now: ${first.background.map(layerText).join(' + ') || 'nothing'}.`] : [], 'reading'));
  },
};
