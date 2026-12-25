import { useCallback, useEffect, useState } from 'react';
import { Check, Download, LoaderCircle, Pencil, RotateCw } from 'lucide-react';
import { EMPTY_PICTURE, walkNodes, openClaims, type ImageNode, type ClaimReport, type ClaimReportText } from '@vb/schema';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { api, ApiError, type ExportFile } from '../api.ts';
import { settled, useProject } from '../state/projectStore.ts';

const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Opens the part on the canvas; a footer note has no part of its own, so its page opens. */
function editPart(t: ClaimReportText) {
  const { setPage, select } = useProject.getState();
  setPage(t.pageId);
  if (!t.partId.includes(':')) select({ nodeId: t.partId });
}

function ClaimRow({ t, busy, onAccept, onEdit }: { t: ClaimReportText; busy: boolean; onAccept: (accept: boolean) => void; onEdit: () => void }) {
  return (
    <li className="grid gap-1 rounded-lg border p-3" data-testid="claim" data-part={t.partId} data-accepted={t.accepted}>
      <p className="font-medium">“{t.text}”</p>
      <p className="text-muted-foreground">{t.by !== 'model' ? '' : t.verdict === 'overstated' ? 'Says more than the source: ' : 'No fact behind it: '}{t.reason}</p>
      {t.suggestion && !t.accepted && <p className="text-muted-foreground">{t.suggestion}</p>}
      <div className="flex gap-2 pt-1">
        {t.accepted
          ? <Button size="xs" variant="ghost" disabled={busy} onClick={() => onAccept(false)}><Check /> Accepted, undo</Button>
          : <Button size="xs" variant="outline" disabled={busy} onClick={() => onAccept(true)}><Check /> Accept as it is</Button>}
        {!t.accepted && <Button size="xs" variant="outline" onClick={onEdit}><Pencil /> Edit</Button>}
      </div>
    </li>
  );
}

/**
 * Export with the claim check in front of it (SYSTEM-CHANGES §7): the words are checked when it opens, every overstated
 * or unsupported text has to be edited or accepted first, and the words the agent wrote itself are listed.
 */
export function ExportDialog({ onClose }: { onClose: () => void }) {
  const projectId = useProject((s) => s.meta?.id);
  const [report, setReport] = useState<ClaimReport | null>(null);
  const [files, setFiles] = useState<ExportFile[] | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try { await work(); } catch (e) { setError(messageOf(e)); } finally { setBusy(false); }
  }, []);
  const check = useCallback(() => run(async () => { if (!projectId) return; if (!(await settled())) throw new Error('Your last changes are not saved yet. Try again when the connection is back.'); setReport(await api.checkClaims(projectId)); }), [projectId, run]);
  useEffect(() => { void check(); }, [check]);
  const waiting = useProject((s) => s.design?.pages.reduce((n, p) => n + [...walkNodes(p.root)].filter((x) => x.type === 'image' && !x.hidden && (x as ImageNode).asset === EMPTY_PICTURE).length, 0) ?? 0);
  if (!projectId) return null;

  const accept = (t: ClaimReportText, yes: boolean) => run(async () => { setFiles(null); setReport(await api.acceptClaim(projectId, t.partId, yes)); });
  const exportPng = () => run(async () => {
    try {
      setFiles((await api.exportPng(projectId)).files);
    } catch (e) {
      // The design changed after the check: show what is open now.
      const body = e instanceof ApiError && e.status === 409 ? (e.body as { report?: ClaimReport }) : null;
      if (!body?.report) throw e;
      setReport(body.report);
    }
  });

  const open = report ? openClaims(report) : [];
  const flagged = report?.texts.filter((t) => t.verdict === 'overstated' || t.verdict === 'unsupported') ?? [];
  const framing = report?.texts.filter((t) => t.verdict === 'framing') ?? [];
  const missing = [...(report?.missingItems ?? []), ...(report?.mustIncludeMissing ?? [])];
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Export</DialogTitle>
          <DialogDescription>
            {!report ? (busy ? 'Checking the words against the facts…' : 'The words are checked before every export.')
              : open.length ? `${open.length} ${open.length === 1 ? 'text needs' : 'texts need'} a look: edit or accept ${open.length === 1 ? 'it' : 'each one'} to export.`
                : 'One PNG per page, 1080 × 1350.'}
          </DialogDescription>
        </DialogHeader>
        {report && (
          <div className="grid max-h-[55vh] gap-4 overflow-y-auto text-sm">
            {flagged.length > 0 && (
              <ul className="grid gap-2" aria-label="Texts to look at">
                {flagged.map((t) => <ClaimRow key={t.partId} t={t} busy={busy} onAccept={(yes) => void accept(t, yes)} onEdit={() => { editPart(t); onClose(); }} />)}
              </ul>
            )}
            {missing.length > 0 && <p data-testid="claims-missing">Not on the design: {missing.map((m) => `“${m}”`).join(', ')}. You can still export.</p>}
            {framing.length > 0 && (
              <details data-testid="claims-framing">
                <summary className="cursor-pointer">Words written by the agent ({framing.length})</summary>
                <ul className="grid gap-1 pt-2 text-muted-foreground">{framing.map((t) => <li key={t.partId}>{t.text}</li>)}</ul>
              </details>
            )}
            {files && (
              <ul className="grid gap-1" aria-label="Exported files">
                {files.map((f) => <li key={f.url}><a className="underline" href={f.url} download={f.name}>{f.name}</a></li>)}
              </ul>
            )}
          </div>
        )}
        {waiting > 0 && <p role="status" className="text-sm text-amber-700 dark:text-amber-400">{waiting === 1 ? 'One photo frame is' : `${waiting} photo frames are`} still empty and will show as a grey placeholder.</p>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          {open.some((t) => t.by === 'none') || (error && !report)
            ? <Button variant="outline" disabled={busy} onClick={() => void check()}><RotateCw /> Check again</Button> : null}
          <Button disabled={busy || !report || open.length > 0} onClick={() => void exportPng()}>
            {busy ? <LoaderCircle className="animate-spin" /> : <Download />} Export PNG
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
