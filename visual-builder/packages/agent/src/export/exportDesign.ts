import { renderPage } from '@vb/renderer';
import { COST_CAP_USD, openClaims, type ClaimReport, type CostEntry, type Design } from '@vb/schema';
import { newRunId } from '../chat/runRegistry.ts';
import { RunBudget } from '../models/budget.ts';
import { claimCheck } from '../nodes/claimCheck.ts';
import { serverRenderCtx } from '../renderCtx.ts';
import type { Runtime } from '../runtime.ts';
import { observeRun } from '../trace/langfuse.ts';

export type ExportedFile = { pageId: string; name: string; url: string };
export type ExportResult =
  | { ok: true; version: number; files: ExportedFile[]; report: ClaimReport }
  | { ok: false; report: ClaimReport };

/** The claim check as a trace of its own: the export is asked for outside any run. */
function checkClaims(rt: Runtime, projectId: string, design: Design): Promise<{ report: ClaimReport; costs: CostEntry[] }> {
  const runId = newRunId();
  return observeRun('check-claims', 'evaluator', { projectId, runId, tags: ['export', design.format.kind] }, () => ({ input: { version: design.version } }), async (o) => {
    const r = await claimCheck(rt, { projectId, runId, design, budget: new RunBudget(COST_CAP_USD[design.format.kind]) });
    o.update(() => ({ output: r.report }));
    return r;
  });
}

/** The claim report of the saved design, brought up to date (only texts that changed are asked about). */
export async function currentClaims(rt: Runtime, projectId: string): Promise<{ report: ClaimReport; costs: CostEntry[] }> {
  const design = await rt.store.loadDesign(projectId);
  return checkClaims(rt, projectId, design);
}

/**
 * Exports the saved design as one PNG per page, under exports/v<version>/. The words are checked first: an overstated or
 * unsupported text the user has not edited or accepted blocks the export (SYSTEM-CHANGES §7).
 */
export async function exportDesign(rt: Runtime, projectId: string): Promise<ExportResult> {
  const design = await rt.store.loadDesign(projectId);
  const { report } = await checkClaims(rt, projectId, design);
  if (openClaims(report).length) return { ok: false, report };
  const ctx = await serverRenderCtx(rt, projectId, 'export');
  const files: ExportedFile[] = [];
  for (const [i, page] of design.pages.entries()) {
    const name = `page-${i + 1}.png`;
    const rel = `exports/v${design.version}/${name}`;
    await rt.store.writeProjectFile(projectId, rel, await rt.measurer.screenshot(renderPage(design, page.id, ctx)));
    files.push({ pageId: page.id, name, url: `/files/projects/${projectId}/${rel}` });
  }
  return { ok: true, version: design.version, files, report };
}
