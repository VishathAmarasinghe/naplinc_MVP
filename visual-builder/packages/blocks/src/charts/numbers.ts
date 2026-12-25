/** Numbers as a chart shows them, and the scale they stand on. */

const group = (n: number, digits: number): string => {
  const [int, frac] = Math.abs(n).toFixed(digits).split('.') as [string, string?];
  const cut = frac?.replace(/0+$/, '');
  return `${int.replace(/\B(?=(\d{3})+$)/g, ',')}${cut ? `.${cut}` : ''}`;
};
const signed = (n: number, text: string) => (n < 0 && /[1-9]/.test(text) ? `−${text}` : text);

/** 1234567.5 → "1,234,567.5"; never more than two digits after the point, small numbers keep what they need. */
export function plainNumber(n: number): string {
  const digits = n !== 0 && Math.abs(n) < 0.01 ? Math.min(8, 1 - Math.floor(Math.log10(Math.abs(n)))) : 2;
  return signed(n, group(n, digits));
}

const STEPS: [number, string][] = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']];
/** 1234567 → "1.2M", for places where the whole number has no room. */
export function shortNumber(n: number): string {
  const size = Math.abs(n);
  // 999,960 is 1M, not 1000K; but 999 stays as it is.
  if (size >= 1000) for (const [by, letter] of STEPS) if (Number((size / by).toFixed(1)) >= 1) return signed(n, `${group(n / by, 1)}${letter}`);
  return plainNumber(n);
}

export type Scale = { min: number; max: number; ticks: number[] };

const tidy = (n: number) => Number(n.toPrecision(12));
/** Round steps (1, 2, 2.5 or 5 times a power of ten) that hold every number. */
export function niceScale(low: number, high: number, wanted = 4): Scale {
  if (low === high) { if (low === 0) high = 1; else if (low > 0) low = 0; else high = 0; }
  const raw = (high - low) / wanted;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].find((s) => s * power >= raw * (1 - 1e-9))! * power;
  const [min, max] = [tidy(Math.floor(low / step + 1e-9) * step), tidy(Math.ceil(high / step - 1e-9) * step)];
  const ticks = Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) => tidy(min + i * step));
  return { min, max, ticks };
}

/** What a person types or pastes as a number: "1,200", "3,5", "€ 40", "12%", "−3". Null for nothing; undefined when it is none. */
export function readNumber(text: string): number | null | undefined {
  let s = text.trim().replace(/[−–]/g, '-').replace(/[\s\u00a0\u202f'’_]/g, '');
  if (s === '' || s === '-') return s === '' ? null : undefined;
  s = s.replace(/^(-?)[$€£¥]/, '$1').replace(/[%$€£¥]$/, '');
  const [commas, points] = [s.split(',').length - 1, s.split('.').length - 1];
  if (commas && points) s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (commas) s = /^-?[1-9]\d{0,2}(,\d{3})+$/.test(s) ? s.replace(/,/g, '') : commas === 1 ? s.replace(',', '.') : s;
  else if (points > 1 && /^-?[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(s)) return undefined;
  const n = Number(s);
  return Number.isFinite(n) ? n : undefined;
}
