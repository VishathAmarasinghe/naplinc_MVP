/** Names a person understands, for what the design calls by short codes. */

const COLORS: Record<string, string> = {
  bg: 'Background', panel: 'Boxes', ink: 'Text', 'ink-muted': 'Softer text', accent: 'Accent', accent2: 'Second accent', 'on-accent': 'Text on accent', 'on-accent2': 'Text on second accent',
};
/** `bg-dark` → "bg dark" → "Bg dark"; `boldRows` → "Bold rows". */
export function plainName(code: string): string {
  const words = code.replace(/([a-z\d])([A-Z])/g, '$1 $2').replace(/[-_]+/g, ' ').trim().toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
/** The name of a colour of the post, by its token: `accent-dark` → "Accent, darker". */
export function colorName(token: string): string {
  const name = token.replace(/^\$/, '');
  if (COLORS[name]) return COLORS[name];
  const shade = /^(.+)-(dark|light)$/.exec(name);
  return shade ? `${colorName(shade[1]!)}, ${shade[2] === 'dark' ? 'darker' : 'lighter'}` : plainName(name);
}

const BLOCKS: Record<string, string> = {
  barChart: 'Bar chart', timeline: 'Timeline', numberedList: 'Steps', beforeAfter: 'Before and after', compare: 'Comparison', tree: 'Tree', bigStat: 'Big number', dotGrid: 'Dot grid', ring: 'Ring', twoColumnBrief: 'Two columns', chart: 'Chart', table: 'Table',
};
export const blockName = (block: string): string => BLOCKS[block] ?? plainName(block);
