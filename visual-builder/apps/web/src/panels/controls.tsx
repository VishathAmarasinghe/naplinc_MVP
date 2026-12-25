import { useState } from 'react';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';

const one = (v: number | readonly number[]) => (Array.isArray(v) ? (v as number[])[0]! : (v as number));

/** A labelled slider: moving it previews, releasing it commits once. */
export function SliderRow({ label, value, min, max, step, format, onPreview, onCommit, disabled }: {
  label: string; value: number; min: number; max: number; step: number; format?: (v: number) => string;
  onPreview: (v: number) => void; onCommit: () => void; disabled?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <Label className="text-xs">{label}</Label>
        <span className="text-xs text-muted-foreground tabular-nums">{format ? format(value) : value}</span>
      </div>
      <Slider
        label={label}
        min={min} max={max} step={step} value={[value]} disabled={disabled}
        onValueChange={(v) => onPreview(one(v))}
        onValueCommitted={() => onCommit()}
      />
    </div>
  );
}

export function PanelTitle({ children }: { children: React.ReactNode }) {
  return <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{children}</h3>;
}

/** Settings that are not always needed, closed until they are. */
export function Fold({ label, children, open }: { label: string; children: React.ReactNode; open?: boolean }) {
  const [first] = useState(open);
  return (
    <details open={first} className="group rounded-lg border">
      <summary className="cursor-pointer list-none px-3 py-2 text-xs font-medium select-none after:float-right after:text-muted-foreground after:content-['+'] group-open:after:content-['–']">{label}</summary>
      <div className="px-3 pb-3">{children}</div>
    </details>
  );
}
