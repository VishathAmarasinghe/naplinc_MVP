import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

/** A skill: written design knowledge in skills/<name>/SKILL.md. Core skills are always given by code; the others load on demand. */
export type Skill = { name: string; description: string; version: string; body: string; core: boolean };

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
  return { name: meta.name, description: meta.description, version: meta.version, core: meta.core === 'true', body: raw.slice(m[0].length).trim() };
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
