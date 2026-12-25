import type { FontRole } from '@vb/schema';

/** Ready groups of words: headline with subline, quote, list and so on. */

export type GroupLine = { name: string; text: string; font: FontRole; size: number; color?: string; style?: Record<string, string>; list?: 'bullet' | 'number' };
/** `h`: about how high it is, to put it in the middle of the page. */
export type TextGroup = { slug: string; name: string; w: number; h: number; gap: number; box?: Record<string, string>; lines: GroupLine[] };

export const TEXT_GROUPS: TextGroup[] = [
  { slug: 'headline', name: 'Headline with a line below', w: 860, h: 300, gap: 24, lines: [
    { name: 'Title', text: 'Your headline goes here', font: 'heading', size: 92 },
    { name: 'Subtitle', text: 'One sentence that says why it matters.', font: 'body', size: 38 },
  ] },
  { slug: 'kicker', name: 'Small line and headline', w: 860, h: 300, gap: 18, lines: [
    { name: 'Small line', text: 'Good to know', font: 'body', size: 30, color: '$accent', style: { 'text-transform': 'uppercase', 'letter-spacing': '0.12em' } },
    { name: 'Title', text: 'A headline with a small line above', font: 'heading', size: 80 },
  ] },
  { slug: 'number', name: 'Big number', w: 560, h: 330, gap: 8, lines: [
    { name: 'Number', text: '75%', font: 'heading', size: 200, color: '$accent' },
    { name: 'What it means', text: 'What this number means', font: 'body', size: 36 },
  ] },
  { slug: 'quote', name: 'Quote with a name', w: 820, h: 330, gap: 28, box: { 'border-left': '6px solid $accent', padding: '8px 0 8px 40px' }, lines: [
    { name: 'Quote', text: '“Write down the sentence people should remember.”', font: 'secondary', size: 54 },
    { name: 'Name', text: 'Name, role', font: 'body', size: 32 },
  ] },
  { slug: 'list', name: 'Heading with a list', w: 760, h: 340, gap: 22, lines: [
    { name: 'Heading', text: 'Three things to do', font: 'secondary', size: 54 },
    { name: 'List', text: 'The first thing\nThe second thing\nThe third thing', font: 'body', size: 36, list: 'bullet' },
  ] },
  { slug: 'card', name: 'Words on a card', w: 760, h: 300, gap: 16, box: { background: '$panel', 'border-radius': '28px', padding: '44px 48px' }, lines: [
    { name: 'Heading', text: 'A short heading', font: 'secondary', size: 48, color: '$ink' },
    { name: 'Text', text: 'Two or three lines that explain it in simple words.', font: 'body', size: 34, color: '$ink' },
  ] },
  { slug: 'button', name: 'Call to action', w: 520, h: 110, gap: 0, box: { background: '$accent', 'border-radius': '999px', padding: '28px 44px' }, lines: [
    { name: 'Call to action', text: 'Read more', font: 'secondary', size: 40, color: '$on-accent', style: { 'text-align': 'center' } },
  ] },
];
