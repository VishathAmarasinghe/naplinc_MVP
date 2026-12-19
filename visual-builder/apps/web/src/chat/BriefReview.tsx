import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { ApproveBriefData, ResumeValue } from '../api.ts';

const CORE_MAX = 140;

/** The brief and its facts before any design is made: edit the audience, message and claims, remove facts, continue. */
export function BriefReview({ data, onContinue, busy }: { data: ApproveBriefData; onContinue: (v: Extract<ResumeValue, { kind: 'approve_brief' }>) => void; busy: boolean }) {
  const [audience, setAudience] = useState(data.brief.audience);
  const [core, setCore] = useState(data.brief.coreMessage);
  const [claims, setClaims] = useState<Record<string, string>>(Object.fromEntries(data.facts.map((f) => [f.id, f.claim])));
  const [kept, setKept] = useState<Record<string, boolean>>(Object.fromEntries(data.facts.map((f) => [f.id, f.approved])));
  const [showDropped, setShowDropped] = useState(false);
  const label = (sourceId: string) => {
    const s = data.sources.find((x) => x.id === sourceId);
    return s?.publisher ?? s?.label ?? sourceId;
  };
  const conflictOf = (id: string) => data.conflicts.find((c) => c.factIds.includes(id));
  const valid = audience.trim() && core.trim() && core.length <= CORE_MAX && data.facts.every((f) => claims[f.id]!.trim());

  return (
    <section aria-label="Brief review" className="flex flex-col gap-3 rounded-lg border bg-card p-3">
      <h3 className="font-medium">Check the brief</h3>
      <div className="flex flex-col gap-1">
        <Label htmlFor="brief-audience">Audience</Label>
        <Input id="brief-audience" value={audience} onChange={(e) => setAudience(e.target.value)} maxLength={200} disabled={busy} />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="brief-core">Core message</Label>
        <Textarea id="brief-core" value={core} onChange={(e) => setCore(e.target.value)} rows={2} disabled={busy} className="resize-none" />
        <p className={`self-end text-xs ${core.length > CORE_MAX ? 'text-destructive' : 'text-muted-foreground'}`}>{core.length}/{CORE_MAX}</p>
      </div>
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium">Facts</p>
        {!data.facts.length && <p className="text-xs text-muted-foreground">No facts with a quote were found; the design will use the brief only.</p>}
        {data.facts.map((f) => {
          const conflict = conflictOf(f.id);
          const on = kept[f.id];
          return (
            <div key={f.id} className={`flex flex-col gap-1 rounded-md border p-2 ${on ? '' : 'opacity-50'}`}>
              <div className="flex items-center gap-2">
                <Input aria-label={`Claim ${f.id}`} value={claims[f.id]} disabled={busy || !on} maxLength={300}
                  onChange={(e) => setClaims({ ...claims, [f.id]: e.target.value })} />
                <Button type="button" size="sm" variant="ghost" disabled={busy} aria-label={on ? `Remove fact ${f.id}` : `Keep fact ${f.id}`}
                  onClick={() => setKept({ ...kept, [f.id]: !on })}>{on ? 'Remove' : 'Keep'}</Button>
              </div>
              <p className="text-xs text-muted-foreground">“{f.quote}” · {label(f.sourceId)}</p>
              {conflict && <Badge variant="destructive" title={conflict.note} className="w-fit">Conflict: {conflict.note}</Badge>}
            </div>
          );
        })}
      </div>
      {data.dropped.length > 0 && (
        <div className="flex flex-col gap-1">
          <button type="button" className="flex items-center gap-1 text-xs text-muted-foreground" aria-expanded={showDropped} onClick={() => setShowDropped(!showDropped)}>
            {showDropped ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />} {data.dropped.length} dropped
          </button>
          {showDropped && (
            <ul className="flex flex-col gap-1 pl-5 text-xs text-muted-foreground">
              {data.dropped.map((d, i) => <li key={i}>{d.claim}: {d.reason}</li>)}
            </ul>
          )}
        </div>
      )}
      <Button type="button" disabled={busy || !valid} onClick={() => onContinue({
        kind: 'approve_brief', brief: { audience: audience.trim(), coreMessage: core.trim() },
        facts: data.facts.map((f) => ({ id: f.id, approved: !!kept[f.id], claim: claims[f.id]!.trim() })),
      })}>Continue</Button>
    </section>
  );
}
