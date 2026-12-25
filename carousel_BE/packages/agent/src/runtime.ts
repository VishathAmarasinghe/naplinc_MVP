import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createIconIndex, emptyIconIndex, type IconIndex } from '@vb/assets';
import { createMeasurer, type Measurer } from '@vb/measure/node';
import { DEFAULT_PLATFORMS, loadBrand, ModelsConfigSchema, PlatformsSchema, type BrandKit, type LogoAsset, type ModelsConfig, type Platforms } from '@vb/schema';
import { FileStore, type Storage } from '@vb/store';
import type { TemplateLibrary, TemplateShelf } from '@vb/templates';
import type { ImageImpl } from './models/image.ts';
import type { SearchImpl } from './models/search.ts';
import { createModelClient, type ChatFactory, type ModelClient } from './models/client.ts';
import { createPromptLoader, type PromptLoader } from './prompts/loader.ts';
import { createSkillLoader, type SkillLoader } from './skills/loader.ts';
import { fileTraceSink } from './trace/trace.ts';

/** carousel_BE/prompts */
export const DEFAULT_PROMPTS_DIR = fileURLToPath(new URL('../../../prompts', import.meta.url));
/** carousel_BE/skills */
export const DEFAULT_SKILLS_DIR = fileURLToPath(new URL('../../../skills', import.meta.url));

export type Runtime = {
  /** See RuntimeOptions. */
  storylineOnly: boolean;
  store: Storage;
  brand: BrandKit;
  /** workspace/platforms.json (built-in defaults when the file is missing). */
  platforms: Platforms;
  icons: IconIndex;
  measurer: Measurer;
  models: ModelClient;
  /** workspace/models.json as parsed. */
  modelsConfig: ModelsConfig;
  prompts: PromptLoader;
  skills: SkillLoader;
  workspace: string;
  /** The carousel templates and their search. Missing: every look is the agent's own. The server sets it once the index runs. */
  templates?: TemplateLibrary;
  /** The same templates without the search: what the chat needs to use one by name. */
  shelf?: TemplateShelf;
  /** The logo of the carousel being made or changed, an asset of its project (look.ts). */
  logo?: LogoAsset;
  /** The photo of who signs it. */
  photo?: LogoAsset;
};

export type RuntimeOptions = {
  /** A run ends with the approved storyline, for cheap work on the words (`npm run storyline`). */
  storylineOnly?: boolean;
  workspace: string;
  /** Another models file than the workspace's models.json (absolute path; scenario runs compare models with it). */
  modelsFile?: string;
  apiKey?: string;
  /** Tests pass FakeChatModel through this. */
  chatFactory?: ChatFactory;
  promptsDir?: string;
  skillsDir?: string;
  /** Reuse a running measurer (tests); otherwise one is launched. */
  measurer?: Measurer;
  /** Tests and fake runs replace OpenAI embeddings. */
  embedImpl?: (texts: string[]) => Promise<number[][]>;
  /** Tests make pictures without OpenAI. */
  imageImpl?: ImageImpl;
  /** Tests search the web without OpenAI. */
  searchImpl?: SearchImpl;
  templates?: TemplateLibrary;
};

/** Everything the agent needs, created once by the server. */
export async function createRuntime(opts: RuntimeOptions): Promise<Runtime> {
  const store = new FileStore(opts.workspace);
  const brandBuf = await store.readWorkspaceFile('brand.json');
  if (!brandBuf) throw new Error(`Missing brand.json in ${opts.workspace}`);
  const brand = loadBrand(JSON.parse(brandBuf.toString('utf8')));
  const platformsBuf = await store.readWorkspaceFile('platforms.json');
  const platforms = platformsBuf ? PlatformsSchema.parse(JSON.parse(platformsBuf.toString('utf8'))) : DEFAULT_PLATFORMS;
  const icons = await createIconIndex(join(opts.workspace, 'icons', 'tabler')).catch(() => emptyIconIndex);
  const modelsBuf = opts.modelsFile ? await readFile(opts.modelsFile) : await store.readWorkspaceFile('models.json');
  if (!modelsBuf) throw new Error(`Missing models.json in ${opts.workspace}`);
  const config = ModelsConfigSchema.parse(JSON.parse(modelsBuf.toString('utf8')));
  const models = createModelClient({ config, trace: fileTraceSink(store), apiKey: opts.apiKey, chatFactory: opts.chatFactory, embedImpl: opts.embedImpl, imageImpl: opts.imageImpl, searchImpl: opts.searchImpl });
  const prompts = createPromptLoader(opts.promptsDir ?? DEFAULT_PROMPTS_DIR);
  const skills = createSkillLoader(opts.skillsDir ?? DEFAULT_SKILLS_DIR);
  const measurer = opts.measurer ?? (await createMeasurer({ filesRoot: opts.workspace }));
  return { storylineOnly: opts.storylineOnly ?? false, store, brand, platforms, icons, measurer, models, modelsConfig: config, prompts, skills, workspace: opts.workspace, ...(opts.templates ? { templates: opts.templates } : {}) };
}
