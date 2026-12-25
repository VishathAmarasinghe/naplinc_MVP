import type { ResumeValue } from '../graph/interrupts.ts';

/**
 * What a chat message means while the looks wait to be picked. Only clear answers: anything else is asked again, because a
 * wrong guess here spends the user's money on the wrong look.
 */
const NUMBER: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6 };
const N = `(?:look |design |concept |number |option |the |no\\.? |#|c)*(\\d{1,2}|${Object.keys(NUMBER).join('|')})`;
const id = (n: string) => `c${NUMBER[n] ?? Number(n)}`;

const COVER = new RegExp(`\\bcover (?:of|from|in) ${N}\\b`);
const SLIDES = new RegExp(`\\b(?:slides|rest|others|other slides|inner slides|pages|style) (?:of|from|in) ${N}\\b`);
const ONE = new RegExp(`^(?:please )?(?:(?:i(?:'ll)? )?(?:use|pick|take|choose|want|like|go with|go for)? ?)${N}(?: look| design| one)?(?: please)?$`);
const MORE = /^(?:(?:show|give|make|plan)(?: me)? )?(?:three|3|some)? ?(?:more|others|other looks|new looks|new ones|different ones)(?: looks| designs)?(?: please)?$/;

export function pickFromText(message: string): Extract<ResumeValue, { kind: 'pick_concept' }> | null {
  const t = message.toLowerCase().replace(/[.!,;]/g, ' ').replace(/\s+/g, ' ').trim();
  const cover = COVER.exec(t)?.[1];
  const slides = SLIDES.exec(t)?.[1];
  if (cover && slides) return id(cover) === id(slides) ? { kind: 'pick_concept', action: 'pick', conceptId: id(slides) } : { kind: 'pick_concept', action: 'mix', conceptId: id(slides), coverOf: id(cover) };
  if (cover || slides) return null;
  if (MORE.test(t)) return { kind: 'pick_concept', action: 'more' };
  const one = ONE.exec(t)?.[1];
  return one ? { kind: 'pick_concept', action: 'pick', conceptId: id(one) } : null;
}

/** "OK", "approve", "looks good": the words are approved. Anything longer says something about them. */
export const saysYes = (text: string): boolean =>
  /^(?:(?:ok(?:ay)?|yes|perfect|great|good|fine)[\s,.!]*)?(?:(?:i )?approved?(?: (?:it|them|the words|the storyline))?|(?:it |they |that |this )?looks? (?:good|great|fine|perfect)(?: to me)?|go (?:on|ahead)|continue|ok(?:ay)?|yes|perfect)[\s.!]*$/i.test(text.trim());
