import type { BackgroundLayer } from '@vb/schema';

/** A layer behind a slide, as an agent reads it. */
export function layerText(l: BackgroundLayer): string {
  switch (l.type) {
    case 'solid': return `solid ${l.color}`;
    case 'gradient': return `gradient ${l.shape === 'round' ? 'from a point outwards,' : l.shape === 'circle' ? 'around a point,' : `${l.angle}°`} ${[l.from, ...(l.via ?? []).map((v) => v.color), l.to].join(' to ')}`;
    case 'dots': return `dots ${l.color}, ${l.gap}px apart, ${l.opacity}`;
    case 'pattern': return `pattern ${l.pattern} ${l.color} ${l.opacity}${l.fade ? `, gone at the ${l.fade}` : ''}`;
    case 'texture': return `texture ${l.texture} ${l.color} ${l.opacity}`;
    case 'overlay': return `overlay ${l.color} ${l.opacity}`;
    case 'image': return `picture ${l.asset}`;
  }
}
