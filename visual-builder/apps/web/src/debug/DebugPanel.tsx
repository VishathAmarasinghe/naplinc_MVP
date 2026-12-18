import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { findNode } from '@vb/ops';
import { renderPage } from '@vb/renderer';
import type { BackgroundLayer, Node, Operation } from '@vb/schema';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { api } from '../api.ts';
import { useRenderCtx } from '../canvas/useRenderCtx.ts';
import { useChecks } from '../checks/checksStore.ts';
import { useProject } from '../state/projectStore.ts';
import { JsonTab } from './JsonTab.tsx';
import { RunTab } from './RunTab.tsx';

/** Sends a batch through the project store; the refusal reason, or null when saved. */
async function send(ops: Operation[], label: string): Promise<string | null> {
  const r = await useProject.getState().applyOps(ops, label);
  return r ? null : useProject.getState().lastError ?? 'The change was not saved';
}

function useLastLogEntry(): unknown {
  const projectId = useProject((s) => s.meta?.id);
  const head = useProject((s) => s.meta?.head);
  const [entry, setEntry] = useState<unknown>(null);
  useEffect(() => {
    if (!projectId) return;
    let live = true;
    api.listOps(projectId).then((log) => live && setEntry(log.at(-1) ?? null)).catch(() => live && setEntry(null));
    return () => {
      live = false;
    };
  }, [projectId, head]);
  return entry;
}

/** Collapsible developer panel: JSON of the selected part and the page (editable), the page HTML, the last operation and timing. */
export function DebugPanel() {
  const [open, setOpen] = useState(false);
  const design = useProject((s) => s.design);
  const pageId = useProject((s) => s.currentPageId);
  const selection = useProject((s) => s.selection);
  const lastMs = useChecks((s) => s.lastMs);
  const ctx = useRenderCtx('canvas');
  const lastEntry = useLastLogEntry();
  const page = design?.pages.find((p) => p.id === pageId);
  const node = design && selection ? (findNode(design, selection.nodeId)?.node as Node | undefined) : undefined;
  const html = useMemo(() => (open && design && page && ctx ? renderPage(design, page.id, ctx) : ''), [open, design, page, ctx]);

  return (
    <section aria-label="Debug" className="flex min-h-0 flex-col border-t">
      <Button variant="ghost" size="sm" className="justify-start rounded-none" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {open ? <ChevronDown /> : <ChevronUp />} Debug
      </Button>
      {open && (
        <Tabs defaultValue="node" className="flex h-80 min-h-0 flex-col gap-2 px-3 pb-3">
          <TabsList>
            <TabsTrigger value="node">Selected node</TabsTrigger>
            <TabsTrigger value="page">Page</TabsTrigger>
            <TabsTrigger value="html">HTML</TabsTrigger>
            <TabsTrigger value="op">Last operation</TabsTrigger>
            <TabsTrigger value="timing">Timing</TabsTrigger>
            <TabsTrigger value="run">Run</TabsTrigger>
          </TabsList>
          <TabsContent value="node" className="flex min-h-0 flex-1 flex-col">
            {node ? (
              <JsonTab
                label="Selected node JSON"
                value={node}
                onApply={(parsed) => send([{ op: 'replace', id: node.id, node: parsed as Node }], 'Edit JSON')}
              />
            ) : (
              <p className="text-xs text-muted-foreground">Select a part on the canvas.</p>
            )}
          </TabsContent>
          <TabsContent value="page" className="flex min-h-0 flex-1 flex-col">
            {page && (
              <JsonTab
                label="Page JSON"
                value={{ background: page.background, root: page.root }}
                onApply={async (parsed) => {
                  const p = parsed as { background?: unknown; root?: unknown };
                  if (!p || typeof p !== 'object' || !Array.isArray(p.background) || !p.root || typeof p.root !== 'object') {
                    return 'Page JSON needs "background" (a list) and "root"';
                  }
                  return send([
                    { op: 'replace', id: page.root.id, node: p.root as Node },
                    { op: 'setBackground', pageId: page.id, layers: p.background as BackgroundLayer[] },
                  ], 'Edit page JSON');
                }}
              />
            )}
          </TabsContent>
          <TabsContent value="html" className="flex min-h-0 flex-1 flex-col">
            <JsonTab label="Page HTML" value={null} text={html} />
          </TabsContent>
          <TabsContent value="op" className="flex min-h-0 flex-1 flex-col">
            <JsonTab label="Last operation" value={lastEntry} />
          </TabsContent>
          <TabsContent value="run" className="flex min-h-0 flex-1 flex-col">
            <RunTab />
          </TabsContent>
          <TabsContent value="timing">
            <p className="text-xs" data-testid="timing">
              Edit to checks: {lastMs === null ? '—' : `${Math.round(lastMs)} ms`}
            </p>
          </TabsContent>
        </Tabs>
      )}
    </section>
  );
}
