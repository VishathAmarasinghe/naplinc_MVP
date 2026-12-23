/** `clock` is a time of day in minutes after midnight ("2pm" and "14:00" are both 840); wk, mo and yr are durations. */
export type NumberUnit = '%' | '$' | '€' | '£' | 'x' | 'ms' | 's' | 'min' | 'h' | 'd' | 'wk' | 'mo' | 'yr' | 'clock' | 'KB' | 'MB' | 'GB' | 'TB';
export type ParsedNumber = { raw: string; value: number; unit?: NumberUnit };
/** A parsed number as stored (Fact.numbers keeps the unit as a plain string). */
export type NumberLike = { raw: string; value: number; unit?: string };

// [currency] number [suffix]. Word suffixes may follow a space; k, M, x and × must touch the number.
const NUMBER_RE = new RegExp(
  String.raw`(?<![\w.,$€£])([$€£])?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?` +
  String.raw`(?:(\s?%)|\s?(million|billion|bn|ms|seconds|second|secs|sec|s|minutes|minute|mins|min|hours|hour|hrs|hr|h|days|day|d|weeks|week|wks|wk|months|month|mos|mo|years|year|yrs|yr|KB|MB|GB|TB)(?![A-Za-z0-9])|(k|M)(?![A-Za-z0-9])|(x|×)(?![A-Za-z0-9]))?`,
  'g',
);

const MULTIPLIER: Record<string, number> = { k: 1e3, M: 1e6, million: 1e6, bn: 1e9, billion: 1e9 };
const WORD_UNIT: Record<string, NumberUnit> = {
  ms: 'ms', seconds: 's', second: 's', secs: 's', sec: 's', s: 's', minutes: 'min', minute: 'min', mins: 'min', min: 'min',
  hours: 'h', hour: 'h', hrs: 'h', hr: 'h', h: 'h', days: 'd', day: 'd', d: 'd', weeks: 'wk', week: 'wk', wks: 'wk', wk: 'wk',
  months: 'mo', month: 'mo', mos: 'mo', mo: 'mo', years: 'yr', year: 'yr', yrs: 'yr', yr: 'yr', KB: 'KB', MB: 'MB', GB: 'GB', TB: 'TB',
};
const DAY = 8.64e7;
// A month and a year by their average length, so 12 months is a year; a month is never a whole number of weeks.
const TO_MS: Partial<Record<NumberUnit, number>> = { ms: 1, s: 1e3, min: 6e4, h: 3.6e6, d: DAY, wk: 7 * DAY, mo: (365.25 / 12) * DAY, yr: 365.25 * DAY };
const TO_BYTES: Partial<Record<NumberUnit, number>> = { KB: 1024, MB: 1024 ** 2, GB: 1024 ** 3, TB: 1024 ** 4 };

const exact = (n: number) => Number(n.toPrecision(15));

type Detail = ParsedNumber & { scale: number; decimals: number };

/**
 * A time of day: "5pm", "9:30 a.m.", "2 PM" (1–12 with am/pm) or "14:00" (24-hour). Not after a letter, digit, dot,
 * comma or colon, and am/pm not followed by a letter ("2 amazing" is not a time).
 */
const CLOCK_RE = /(?<![\w.,:])(?:(\d{1,2})(?::([0-5]\d))?\s?([ap])\.?m\.?(?![A-Za-z])|([01]?\d|2[0-3]):([0-5]\d)(?![\d:]))/gi;

function clockTimes(text: string): (Detail & { index: number; end: number })[] {
  const out: (Detail & { index: number; end: number })[] = [];
  for (const m of text.matchAll(CLOCK_RE)) {
    const [raw, h12, m12, half, h24, m24] = m;
    let minutes: number;
    if (h12 !== undefined) {
      const h = Number(h12);
      if (h < 1 || h > 12) continue;
      minutes = ((h % 12) + (half!.toLowerCase() === 'p' ? 12 : 0)) * 60 + Number(m12 ?? 0);
    } else minutes = Number(h24) * 60 + Number(m24);
    out.push({ raw: raw!.trim(), value: minutes, unit: 'clock', scale: 1, decimals: 0, index: m.index!, end: m.index! + raw!.length });
  }
  return out;
}

function parseDetailed(text: string): Detail[] {
  const clocks = clockTimes(text);
  const out: (Detail & { index: number })[] = [...clocks];
  for (const m of text.matchAll(NUMBER_RE)) {
    if (clocks.some((c) => m.index! < c.end && m.index! + m[0].length > c.index)) continue;
    const [raw, currency, int, frac, pct, word, mult, times] = m;
    const base = Number(`${int!.replace(/,/g, '')}${frac ? `.${frac}` : ''}`);
    const multKey = word && MULTIPLIER[word] ? word : mult;
    const scale = multKey ? MULTIPLIER[multKey]! : 1;
    let unit: NumberUnit | undefined;
    if (currency) unit = currency as NumberUnit;
    else if (pct) unit = '%';
    else if (times) unit = 'x';
    else if (word && WORD_UNIT[word]) unit = WORD_UNIT[word];
    out.push({ raw: raw!.trim(), value: exact(base * scale), ...(unit ? { unit } : {}), scale, decimals: frac?.length ?? 0, index: m.index! });
  }
  // In reading order, without the match positions.
  return out.sort((a, b) => a.index - b.index).map(({ raw, value, unit, scale, decimals }) => ({ raw, value, ...(unit ? { unit } : {}), scale, decimals }));
}

/** Every number in the text with its unit; k/M/bn multiply the value. Time and data units are kept as written. */
export function parseNumbers(text: string): ParsedNumber[] {
  return parseDetailed(text).map(({ raw, value, unit }) => ({ raw, value, ...(unit ? { unit } : {}) }));
}

function kind(unit: string | undefined): { key: string; factor: number } {
  const u = unit as NumberUnit | undefined;
  if (u && TO_MS[u]) return { key: 'time', factor: TO_MS[u]! };
  if (u && TO_BYTES[u]) return { key: 'data', factor: TO_BYTES[u]! };
  return { key: u ?? '', factor: 1 };
}

const detail = (n: NumberLike): { scale: number; decimals: number } => parseDetailed(n.raw)[0] ?? { scale: 1, decimals: 0 };

/**
 * Whether `a` (as written in a claim) states the number `b` (from a quote): same unit family, and within 0.5%
 * or equal to b rounded to a's written decimals.
 */
export function sameNumber(a: NumberLike, b: NumberLike): boolean {
  const ka = kind(a.unit);
  const kb = kind(b.unit);
  if (ka.key !== kb.key) return false;
  // A time of day is either the same minute or another time.
  if (ka.key === 'clock') return a.value === b.value;
  const na = a.value * ka.factor;
  const nb = b.value * kb.factor;
  if (Math.abs(na - nb) <= 0.005 * Math.abs(nb)) return true;
  if (a.unit !== b.unit) return false;
  const da = detail(a);
  const p = 10 ** da.decimals;
  return exact((Math.round((b.value / da.scale) * p) / p) * da.scale) === a.value;
}
