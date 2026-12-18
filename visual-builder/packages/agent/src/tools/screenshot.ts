import { renderPage } from '@vb/renderer';
import { AGENT_MAX_SCREENSHOTS, ScreenshotArgsSchema, type ScreenshotArgs } from '@vb/schema';
import { serverRenderCtx } from '../renderCtx.ts';
import { textOutput, type AgentTool } from './types.ts';

export const screenshotTool: AgentTool<ScreenshotArgs> = {
  name: 'screenshot',
  description: 'Take a 1080x1350 screenshot of one page of the working design and look at it. Use it after visual or layout changes to judge the result.',
  schema: ScreenshotArgsSchema,
  label: (args, s) => {
    const i = s.draft.design.pages.findIndex((p) => p.id === args.pageId);
    return `Looking at page ${i >= 0 ? i + 1 : args.pageId}`;
  },
  async run(args, s) {
    if (s.screenshots >= AGENT_MAX_SCREENSHOTS) return textOutput('Screenshot limit reached for this message.');
    if (!s.draft.design.pages.some((p) => p.id === args.pageId)) return textOutput(`Page ${args.pageId} not found.`);
    const html = renderPage(s.draft.design, args.pageId, await serverRenderCtx(s.rt, s.projectId, 'export'));
    const png = await s.rt.measurer.screenshot(html, { hideText: args.hideText });
    s.screenshots += 1;
    await s.rt.store.writeProjectFile(s.projectId, `runs/${s.runId}/shots/${s.screenshots}-${args.pageId}.png`, png);
    await s.rt.store.appendProjectLine(s.projectId, `runs/${s.runId}/shots.jsonl`, { name: `${s.screenshots}-${args.pageId}.png`, pageId: args.pageId });
    return { text: `Screenshot of ${args.pageId} attached below.`, image: { png, detail: args.detail, caption: args.pageId }, endTurn: false };
  },
};
