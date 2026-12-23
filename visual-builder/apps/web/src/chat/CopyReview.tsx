import { useMemo, useState } from 'react';
import { AlertTriangle, ChevronDown, MessageSquareText, PenLine } from 'lucide-react';
import { Confirmation, ConfirmationAction, ConfirmationActions, ConfirmationDescription, ConfirmationRequest, ConfirmationTitle } from '@/components/ai-elements/confirmation';
import { COPY_LIMITS, HEADLINE_MAX_CHARS, type CopyText, type Fact } from '@vb/schema';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import type { ApproveCopyData, CopyEdit, ResumeValue } from '../api.ts';

/** The id the server gives the call to action in edits (@vb/agent CTA_ID). */
const CTA_ID = 'callToAction';
const KIND_LABEL: Record<CopyText['kind'], string> = {
  headline: 'Headline', subtitle: 'Subtitle', item: 'Point', detail: 'Detail', label: 'Label', small: 'Small text', source: 'Source', example: 'Example',
};

type Field = { id: string; label: string; text: string; max: number; facts: Fact[]; note: string; required: boolean; byUser: boolean };

function Facts({ facts, label }: { facts: Fact[]; label: (sourceId: string) => string }) {
  if (!facts.length) return null;
  return (
    <ul className="flex flex-col gap-0.5 text-xs text-muted-foreground">
      {facts.map((f) => <li key={f.id}><span className="text-foreground/80">{f.claim}</span> · “{f.quote}” · {label(f.sourceId)}</li>)}
    </ul>
  );
}

/**
 * The words of the two agents before any design is made (plan phase 5): edit any text, see the facts behind it, then
 * approve; or send a comment back to the content agent, which changes the words and shows them again.
 */
export function CopyReview({ data, busy, onAnswer }: { data: ApproveCopyData; busy: boolean; onAnswer: (v: Extract<ResumeValue, { kind: 'approve_copy' }>) => void }) {
  const { copy } = data;
  const factOf = useMemo(() => new Map(data.facts.map((f) => [f.id, f])), [data.facts]);
  const fields = useMemo<Field[]>(() => {
    const of = (t: CopyText, label: string, max: number): Field => ({
      id: t.id, label, text: t.text, max, facts: t.factIds.map((id) => factOf.get(id)).filter((f): f is Fact => Boolean(f)), note: t.note, required: t.required, byUser: Boolean(t.byUser),
    });
    return [
      of(copy.headline, 'Headline', HEADLINE_MAX_CHARS),
      ...copy.headlineOptions.map((h, i) => of(h, `Other headline ${i + 1}`, HEADLINE_MAX_CHARS)),
      ...copy.texts.map((t) => of(t, KIND_LABEL[t.kind], COPY_LIMITS.textChars)),
      ...(copy.callToAction !== null ? [{ id: CTA_ID, label: 'Call to action', text: copy.callToAction, max: COPY_LIMITS.textChars, facts: [], note: '', required: false, byUser: Boolean(copy.callToActionByUser) }] : []),
    ];
  }, [copy, factOf]);
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(fields.map((f) => [f.id, f.text])));
  const [comment, setComment] = useState('');
  const sourceLabel = (sourceId: string) => {
    const s = data.sources.find((x) => x.id === sourceId);
    return s?.publisher ?? s?.label ?? sourceId;
  };

  const edits: CopyEdit[] = fields.filter((f) => values[f.id]!.trim() !== f.text).map((f) => ({ id: f.id, text: values[f.id]!.trim() }));
  const wrong = fields.find((f) => !values[f.id]!.trim() || values[f.id]!.trim().length > f.max);

  return (
    <Confirmation aria-label="Words review" className="gap-3">
      <ConfirmationTitle icon={<PenLine />}>
        <span className="flex items-center justify-between gap-2">Check the words <Badge variant="secondary">version {copy.version}</Badge></span>
      </ConfirmationTitle>
      <ConfirmationDescription>The content agent wrote these from your input. Change any text; the designer then gets them with its note.</ConfirmationDescription>

      {data.message && (
        <Collapsible className="rounded-md border bg-muted/30 px-2 py-1.5">
          <CollapsibleTrigger className="group/note flex w-full items-center gap-2 text-left text-xs text-muted-foreground hover:text-foreground">
            <MessageSquareText className="size-3.5" aria-hidden />
            <span className="flex-1">The content agent’s note to the designer</span>
            <ChevronDown className="size-3.5 transition-transform group-data-[panel-open]/note:rotate-180" aria-hidden />
          </CollapsibleTrigger>
          <CollapsibleContent>
            <p data-testid="handover-note" className="mt-2 text-xs whitespace-pre-wrap">{data.message}</p>
          </CollapsibleContent>
        </Collapsible>
      )}

      {data.open.length > 0 && (
        <div role="alert" className="flex flex-col gap-1 rounded-md border border-amber-500/40 bg-amber-500/5 p-2 text-xs">
          <span className="flex items-center gap-1.5 font-medium"><AlertTriangle className="size-3.5 text-amber-600" aria-hidden /> Not settled yet</span>
          <ul className="list-disc pl-5">{data.open.map((o) => <li key={o}>{o}</li>)}</ul>
        </div>
      )}

      {data.changes.length > 0 && (
        <div className="flex flex-col gap-1 text-xs">
          <p className="font-medium">Changed since you last looked</p>
          <ul className="flex flex-col gap-0.5">
            {data.changes.map((c) => <li key={c.id}>{c.before !== null && <span className="text-muted-foreground line-through">{c.before}</span>} {c.after ?? <span className="text-muted-foreground">removed</span>}</li>)}
          </ul>
        </div>
      )}

      <dl className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 text-xs">
        <dt className="text-muted-foreground">Message</dt><dd>{copy.coreMessage}</dd>
        <dt className="text-muted-foreground">For</dt><dd>{copy.audience}</dd>
        {copy.mustInclude.length > 0 && <><dt className="text-muted-foreground">Must show</dt><dd className="flex flex-wrap gap-1">{copy.mustInclude.map((m) => <Badge key={m} variant="outline" className="h-4 text-[10px]">{m}</Badge>)}</dd></>}
      </dl>

      <div className="flex flex-col gap-2.5">
        {fields.map((f) => {
          const v = values[f.id]!;
          const over = v.trim().length > f.max;
          const changed = v.trim() !== f.text;
          return (
            <div key={f.id} className="flex flex-col gap-1">
              <div className="flex items-center gap-1.5">
                <Label htmlFor={`copy-${f.id}`} className="text-xs">{f.label}</Label>
                {!f.required && f.id !== CTA_ID && <Badge variant="outline" className="h-4 text-[10px]">optional</Badge>}
                {(f.byUser || changed) && <Badge variant="secondary" className="h-4 text-[10px]">your words</Badge>}
                <span className={cn('ml-auto text-[10px]', over ? 'text-destructive' : 'text-muted-foreground')}>{v.trim().length}/{f.max}</span>
              </div>
              <Input id={`copy-${f.id}`} className="bg-background" aria-label={`${f.label} (${f.id})`} value={v} disabled={busy} aria-invalid={over || !v.trim()}
                onChange={(e) => setValues({ ...values, [f.id]: e.target.value })} />
              <Facts facts={f.facts} label={sourceLabel} />
              {f.note && <p className="text-xs text-muted-foreground italic">For the designer: {f.note}</p>}
            </div>
          );
        })}
      </div>

      <div className="flex flex-col gap-1.5 border-t pt-3">
        <Label htmlFor="copy-comment" className="text-xs">Ask the content agent for a change</Label>
        <Textarea id="copy-comment" value={comment} onChange={(e) => setComment(e.target.value)} rows={2} maxLength={2000} disabled={busy}
          placeholder="For example: make the headline about saving time, not money." className="resize-none bg-background" />
        <Button type="button" size="sm" variant="outline" className="self-start" disabled={busy || !comment.trim() || Boolean(wrong)}
          onClick={() => onAnswer({ kind: 'approve_copy', action: 'change', version: copy.version, edits, comment: comment.trim() })}>Ask for this change</Button>
      </div>
      <ConfirmationRequest>
        <ConfirmationActions>
          <ConfirmationAction size="default" disabled={busy || Boolean(wrong)} onClick={() => onAnswer({ kind: 'approve_copy', action: 'approve', version: copy.version, edits })}>
            {edits.length ? `Approve with ${edits.length} change${edits.length === 1 ? '' : 's'}` : 'Approve the words'}
          </ConfirmationAction>
        </ConfirmationActions>
      </ConfirmationRequest>
    </Confirmation>
  );
}
