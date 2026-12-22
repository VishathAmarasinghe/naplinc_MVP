import { readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';

/** A picture that comes with a skill: a file in its folder (a moodboard), shown to the agent with the text. */
export type SkillImage = { /** Absolute path. */ path: string; /** The file name, e.g. board-1.png. */ name: string };

/**
 * A skill: written design knowledge in skills/<name>/SKILL.md, and the pictures beside it. Core skills are always given
 * by code; the others load on demand. `agent`: the one agent that may load it (front matter `agent:`); a skill without
 * it is offered to today's chat agent.
 */
export type Skill = { name: string; description: string; version: string; body: string; core: boolean; agent: string | null; images: SkillImage[] };

/** Pictures in a skill's folder are sent to the model, so only formats it reads. */
const IMAGE_TYPES = new Set(['.png', '.jpg', '.jpeg', '.webp']);

export interface SkillLoader {
  list(): Skill[];
  /** Throws `Unknown skill "<name>"`. */
  load(name: string): Skill;
}

const FRONT = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/;

function parse(dir: string, folder: string): Skill {
  const file = `skills/${folder}/SKILL.md`;
  const raw = readFileSync(join(dir, folder, 'SKILL.md'), 'utf8');
  const m = raw.match(FRONT);
  const meta: Record<string, string> = {};
  for (const line of (m?.[1] ?? '').split(/\r?\n/)) {
    const kv = line.match(/^([\w-]+):\s*(.*)$/);
    if (kv) meta[kv[1]!] = kv[2]!.trim();
  }
  if (!m || !meta.name || !meta.description || !meta.version || !meta.date) {
    throw new Error(`${file}: front matter needs name, description, version and date`);
  }
  const images = readdirSync(join(dir, folder)).filter((f) => IMAGE_TYPES.has(extname(f).toLowerCase())).sort().map((name) => ({ path: join(dir, folder, name), name }));
  return {
    name: meta.name, description: meta.description, version: meta.version, core: meta.core === 'true', agent: meta.agent || null,
    body: raw.slice(m[0].length).trim(), images,
  };
}

/**
 * Skills are source files in the repo's skills/ folder, read once and cached. `instead` gives another skill's text for a
 * name: test D of the two-agent plan draws with today's system and the new art direction.
 */
export function createSkillLoader(dir: string, instead: Record<string, string> = {}): SkillLoader {
  let cache: Map<string, Skill> | null = null;
  const all = () => {
    if (cache) return cache;
    const found = new Map<string, Skill>();
    for (const folder of readdirSync(dir).sort()) {
      if (!statSync(join(dir, folder)).isDirectory()) continue;
      const skill = parse(dir, folder);
      found.set(skill.name, skill);
    }
    cache = found;
    return found;
  };
  return {
    list: () => [...all().values()],
    load(name) {
      const wanted = instead[name] ?? name;
      const s = all().get(wanted);
      if (!s) throw new Error(`Unknown skill "${wanted}"`);
      return s;
    },
  };
}
