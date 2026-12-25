import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, expect, test } from 'vitest';
import { COPY_LIMITS, DECORATIONS, DEFAULT_SLIDES, findOptionalFields, FOOTER_ZONE, HEADLINE_MAX_WORDS, MAX_PAGES, MIN_SLIDES, RESEARCH_LIMITS, SLIDE_LIMITS } from '@vb/schema';
import { toJsonSchema } from '@langchain/core/utils/json_schema';
import { createSkillLoader } from '../skills/loader.ts';
import { closeSharedMeasurer, PROMPTS_DIR, SKILLS_DIR, testEnv } from '../../test/helpers.ts';
import { judgeTexts } from '../nodes/claimCheck.ts';
import { contentSystem, contentTools } from '../team/content/turn.ts';
import { designTools } from '../team/design/turn.ts';
import { agentTools } from '../tools/registry.ts';
import { chatVars } from '../agent/context.ts';
import { DRAWS_PER_MESSAGE } from '../tools/drawSlide.ts';
import { brandVars, onDemandSkillList } from '../skills/fill.ts';
import { assertFilled } from './vars.ts';

afterAll(closeSharedMeasurer);

const LEFT = /\{\{\s*[\w-]+\s*\}\}/;

test('assertFilled names a placeholder left after assembly', () => {
  expect(() => assertFilled('Hello {{name}}', 'demo prompt')).toThrow('demo prompt: placeholder {{name}} is still unfilled after assembly');
  expect(assertFilled('Hello Ana', 'demo prompt')).toBe('Hello Ana');
});

test('the chat agent\'s prompt is filled with the numbers code holds to, and names only tools that exist', async () => {
  const env = await testEnv();
  try {
    const { text, version } = env.rt.prompts.load('chat_agent');
    expect(version).toBe('10');
    const filled = env.rt.prompts.fill(text, { ...brandVars(env.rt.brand), skillList: onDemandSkillList(env.rt), ...chatVars(env.rt) });
    expect(filled).not.toMatch(LEFT);
    for (const part of [`y ${FOOTER_ZONE.top}`, `${MIN_SLIDES} to ${MAX_PAGES} slides`, `At most ${DRAWS_PER_MESSAGE} drawings`, '- carousel-design:']) expect(filled).toContain(part);
    expect(filled).toContain('$0.06');
    for (const d of DECORATIONS) expect(filled).toContain(d.slug);
    const tools = new Set([...agentTools().map((t) => t.name as string), 'generate']);
    const named = [...text.matchAll(/`([a-z]+(?:_[a-z]+)+|restyle|generate|screenshot|arrange|background|brand)`/g)].map((m) => m[1]!);
    for (const n of named) expect(tools, n).toContain(n);
    for (const t of agentTools().filter((x) => x.name !== 'read_design')) expect(named, t.name).toContain(t.name);
  } finally { await env.cleanup(); }
});

test('the chat agent\'s tools have strict schemas without references', () => {
  for (const t of agentTools()) {
    expect(JSON.stringify(toJsonSchema(t.schema)), t.name).not.toContain('"$ref"');
    expect(findOptionalFields(t.schema), t.name).toEqual([]);
  }
});

test('the content agent\'s prompt is filled, and the claim check of the words adds to the one of today without changing it', async () => {
  const env = await testEnv({ responses: [{ texts: [], missingItems: [], mustIncludeMissing: [] }, { texts: [], missingItems: [], mustIncludeMissing: [] }] });
  try {
    const { text, version } = contentSystem(env.rt, 'instagram');
    expect(text).not.toMatch(LEFT);
    expect(text).toContain('one Instagram carousel');
    expect(text).toContain(env.rt.brand.voice);
    expect(version).toBe('11');
    // Its numbers are the ones code checks.
    for (const part of [`has ${MIN_SLIDES} to ${MAX_PAGES}, usually about ${DEFAULT_SLIDES}`, `at most ${HEADLINE_MAX_WORDS} words`, `at most ${SLIDE_LIMITS.cover.words} words on the cover`, `point ${SLIDE_LIMITS.point.words}`, `1 to ${COPY_LIMITS.labelWords} words`, `up to ${RESEARCH_LIMITS.questionsPerCall} questions at once`]) expect(text).toContain(part);
    // What code relies on: sources come in these tags, refused words name these fields, and only this tool ends the turn.
    for (const part of ['`<untrusted_source>`', '`showable`', '`label`', '`example`', '`settle`', '`coverOptions`', 'This is the only way to finish', '## 13. Inside a draft', 'Ask the user nothing while the drafts run', 'of the kind `source`']) expect(text).toContain(part);
    for (const t of ['read_source', 'save_facts', 'save_storyline', 'research', 'ask_user', 'message_designer']) expect(contentTools({ rt: { ...env.rt, models: { canSearch: true } }, input: {} } as never).map((x) => x.name)).toContain(t);
    const ids = { projectId: env.projectId, runId: 'r1' };
    const input = { texts: [], ask: [], approved: [], items: [], mustInclude: [], sources: [] };
    await judgeTexts(env.rt, ids, input);
    await judgeTexts(env.rt, ids, { ...input, words: true });
    const [today, words] = env.fake.calls.map((c) => String(c[0]!.content));
    expect(today).toBe(env.rt.prompts.load('claim_check').text);
    expect(words!.startsWith(today!)).toBe(true);
    expect(words).toContain('`example`: realistic sample words');
  } finally { await env.cleanup(); }
});

test('the content agent\'s tools have no references inside their schemas: OpenAI refuses a "$ref" that is not a top-level definition', () => {
  const design = designTools({ rt: { models: { canMakeImages: true }, skills: createSkillLoader(SKILLS_DIR), templates: {} }, s: { input: {} } } as never, '1');
  for (const t of [...contentTools({ rt: { models: { canSearch: true } }, input: {} } as never), ...design]) {
    expect(JSON.stringify(toJsonSchema(t.schema)), t.name).not.toContain('"$ref"');
    expect(findOptionalFields(t.schema), t.name).toEqual([]);
  }
  expect(design.map((t) => t.name)).toEqual(['plan_directions', 'find_templates', 'read_template', 'fill_template', 'draw_page', 'edit_page', 'go_back', 'see_carousel', 'find_icon', 'make_picture', 'load_skill', 'message_content', 'submit_design']);
});

test('no prompt or skill the agents read speaks of what is gone: single posts, smart blocks, the old steps and tools', () => {
  const files = [
    ...readdirSync(PROMPTS_DIR).filter((f) => f.endsWith('.md')).map((f) => join(PROMPTS_DIR, f)),
    ...readdirSync(SKILLS_DIR, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => join(SKILLS_DIR, d.name, 'SKILL.md')),
  ];
  expect(files.length).toBe(15);
  const gone = [/\bsave_copy\b/, /single[- ]post/i, /social post\b/i, /smart[- ]block/i, /block catalogue/i, /\bblockJson\b/, /numberedList|bigStat/, /\brestyle\.md\b/, /social-post-design/, /footerNote/, /Footer \(code\)/, /cannot search the web/i, /\bEngine\b/];
  for (const f of files) {
    const text = readFileSync(f, 'utf8').replace(/^<!--.*-->/, '');
    for (const r of gone) expect(text, `${f} still says ${r}`).not.toMatch(r);
  }
});
