'use client';

import { useState } from 'react';
import { cn } from '@/lib/utils';

export const tool = (on = false) => cn('flex h-8 min-w-8 shrink-0 items-center justify-center gap-1 rounded-lg px-1.5 text-sm transition-colors [&_svg]:size-4', on ? 'bg-primary/15 text-primary' : 'text-foreground hover:bg-primary/10 hover:text-primary', 'disabled:pointer-events-none disabled:opacity-40');

export function Tool({ label, on, onClick, children, disabled }: { label: string; on?: boolean; onClick: () => void; children: React.ReactNode; disabled?: boolean }) {
  return <button type="button" title={label} aria-label={label} aria-pressed={on} disabled={disabled} onClick={onClick} className={tool(on)}>{children}</button>;
}

export const Line = () => <span className="mx-0.5 h-5 w-px shrink-0 bg-border" aria-hidden />;
export const Title = ({ children }: { children: React.ReactNode }) => <h2 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{children}</h2>;

export function Slide({ label, value, min, max, step = 1, show, onChange }: { label: string; value: number; min: number; max: number; step?: number; show: string; onChange: (v: number) => void }) {
  return (
    <label className="block space-y-1.5 text-xs">
      <span className="flex justify-between"><span>{label}</span><span className="tabular-nums text-muted-foreground">{show}</span></span>
      <input type="range" aria-label={label} min={min} max={max} step={step} value={Math.min(max, Math.max(min, value))} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-primary" />
    </label>
  );
}

export function NumberField({ label, value, onValue, disabled }: { label: string; value: number; onValue?: (v: number) => void; disabled?: boolean }) {
  const [text, setText] = useState<string | null>(null);
  const shown = String(Math.round(value * 10) / 10 + 0);
  const send = () => { const v = Number((text ?? shown).replace(',', '.')); setText(null); if (text !== null && text.trim() && Number.isFinite(v) && String(v) !== shown) onValue?.(v); };
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="w-12 shrink-0 text-muted-foreground">{label}</span>
      <input
        aria-label={label} inputMode="decimal" disabled={disabled || !onValue} value={text ?? shown}
        onChange={(e) => setText(e.target.value)} onBlur={send}
        onKeyDown={(e) => { if (e.key === 'Enter') { send(); e.currentTarget.blur(); } }}
        className="h-8 w-full min-w-0 rounded-md border border-input bg-transparent px-2 tabular-nums outline-none focus-visible:border-ring disabled:opacity-60"
      />
    </label>
  );
}

/** A few choices of which one holds. */
export function Choice<T extends string>({ label, value, options, onValue }: { label: string; value: T; options: readonly { value: T; name: string; icon?: React.ReactNode }[]; onValue: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-lg border border-border p-0.5">
      {options.map((o) => (
        <button
          key={o.value} type="button" role="radio" aria-checked={value === o.value} aria-label={o.name} title={o.name} onClick={() => onValue(o.value)}
          className={cn('flex h-7 min-w-fit flex-1 items-center justify-center rounded-md px-1.5 text-xs whitespace-nowrap transition-colors [&_svg]:size-4', value === o.value ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:text-primary')}
        >{o.icon ?? o.name}</button>
      ))}
    </div>
  );
}
