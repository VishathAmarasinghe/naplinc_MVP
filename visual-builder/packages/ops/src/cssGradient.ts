import { GRADIENT_STOPS_MAX, type Color, type Gradient } from '@vb/schema';

const SIDES: Record<string, number> = { top: 0, 'top right': 45, right: 90, 'bottom right': 135, bottom: 180, 'bottom left': 225, left: 270, 'top left': 315 };
const angleOf = (first: string): number | null => {
  const deg = /^(-?[\d.]+)deg$/.exec(first);
  if (deg) return Number(deg[1]);
  const to = /^to ([a-z ]+)$/.exec(first);
  if (!to) return null;
  const words = to[1]!.trim().split(/\s+/).sort((a, b) => Number(/left|right/.test(a)) - Number(/left|right/.test(b))).join(' ');
  return SIDES[words] ?? null;
};
const colorOf = (v: string): Color | null => {
  const m = /^(?:\$([a-z][\w-]*)|var\(--([a-z][\w-]*)\)|(#[0-9a-f]{6}))$/i.exec(v);
  return m ? ((m[3] ? m[3].toUpperCase() : `$${m[1] ?? m[2]}`) as Color) : null;
};

/** A straight gradient written in CSS, as one that can be turned and recoloured; null when it holds more than that. */
export function cssGradient(value: string | undefined): Gradient | null {
  const m = /^linear-gradient\((.*)\)$/is.exec(value?.trim() ?? '');
  if (!m) return null;
  const parts = m[1]!.split(/,(?![^(]*\))/).map((x) => x.trim());
  const angle = angleOf(parts[0]!.toLowerCase());
  const stops = (angle === null ? parts : parts.slice(1)).map((x) => /^(.*?)(?:\s+(-?[\d.]+)%)?$/.exec(x)!).map((s) => ({ color: colorOf(s[1]!), at: s[2] === undefined ? null : Number(s[2]) / 100 }));
  const n = stops.length;
  if (n < 2 || n - 2 > GRADIENT_STOPS_MAX || stops.some((s) => !s.color)) return null;
  // The ends lie at the edges; a gradient that begins further in is another one.
  if ((stops[0]!.at ?? 0) !== 0 || (stops[n - 1]!.at ?? 1) !== 1) return null;
  const via = stops.slice(1, -1);
  if (via.some((s) => s.at === null) && via.some((s) => s.at !== null)) return null;
  return {
    type: 'gradient', angle: ((((angle ?? 180) % 360) + 360) % 360), from: stops[0]!.color!, to: stops[n - 1]!.color!,
    ...(via.length ? { via: via.map((s, i) => ({ color: s.color!, at: Math.min(1, Math.max(0, s.at ?? (i + 1) / (n - 1))) })) } : {}),
  };
}
