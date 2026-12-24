import type { ToolSpec } from '../models/client.ts';
import { applyEditTool } from './applyEdit.ts';
import { checkLayoutTool } from './checkLayout.ts';
import { readDesignTool } from './readDesign.ts';
import { readPartTool } from './readPart.ts';
import { screenshotTool } from './screenshot.ts';
import type { AgentTool } from './types.ts';
import { undoLastVersionTool } from './undoLastVersion.ts';
import { loadSkillTool } from './loadSkill.ts';
import { drawSlideTool } from './drawSlide.ts';
import { editSlidesTool } from './editSlides.ts';
import { restyleTool } from './restyle.ts';
import { writePostTextTool } from './writePostText.ts';

/** The tools every chat message gets, in the order the model sees them. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const BUILTIN: AgentTool<any>[] = [readDesignTool, readPartTool, checkLayoutTool, screenshotTool, applyEditTool, editSlidesTool, drawSlideTool, restyleTool, writePostTextTool, undoLastVersionTool, loadSkillTool];
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const extra = new Map<string, AgentTool<any>>();

/** The server registers generate here. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function registerAgentTool(tool: AgentTool<any>): void { extra.set(tool.name, tool); }
export function unregisterAgentTool(name: string): void { extra.delete(name); }

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function agentTools(): AgentTool<any>[] { return [...BUILTIN, ...extra.values()]; }

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function toolSpecs(tools: AgentTool<any>[]): ToolSpec[] {
  return tools.map((t) => ({ name: t.name, description: t.description, schema: t.schema }));
}
