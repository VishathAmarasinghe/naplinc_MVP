import { freeName } from '../templates/gallery.ts';

const NAME_MAX = 48;

/** A post's name from the message that starts it: its first line, cut between words. */
export function nameFrom(message: string, taken: string[]): string {
  const line = message.trim().split('\n')[0]!.replace(/\s+/g, ' ').trim();
  if (line.length <= NAME_MAX) return freeName(line || 'New post', taken);
  const cut = line.slice(0, NAME_MAX);
  return freeName(`${(cut.includes(' ') ? cut.slice(0, cut.lastIndexOf(' ')) : cut).replace(/[\s,.;:–-]+$/, '')}…`, taken);
}

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [['year', 31_536_000], ['month', 2_592_000], ['week', 604_800], ['day', 86_400], ['hour', 3600], ['minute', 60]];
const words = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

/** "20 minutes ago", "yesterday". */
export function ago(at: string, now = Date.now()): string {
  const s = Math.max(0, (now - Date.parse(at)) / 1000);
  const unit = UNITS.find(([, size]) => s >= size);
  return unit ? words.format(-Math.floor(s / unit[1]), unit[0]) : 'just now';
}
