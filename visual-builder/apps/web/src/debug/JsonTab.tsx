import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { parseJsonWithLine } from './parseJsonWithLine.ts';

type Props = {
  label: string;
  /** The JSON shown; editing starts again from it whenever it changes. */
  value: unknown;
  /** Read-only text (HTML, the log) when there is no onApply. */
  text?: string;
  /** Sends the parsed value; resolves to an error message, or null when it was saved. */
  onApply?: (parsed: unknown) => Promise<string | null>;
};

/** A JSON editor with Apply: bad JSON shows "Line N: …" and sends nothing; a refused batch shows the server's reason. */
export function JsonTab({ label, value, text, onApply }: Props) {
  const source = text ?? JSON.stringify(value, null, 2) ?? '';
  const [draft, setDraft] = useState(source);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setDraft(source);
    setError(null);
  }, [source]);

  const apply = async () => {
    if (!onApply) return;
    const parsed = parseJsonWithLine(draft);
    if (!parsed.ok) return setError(parsed.message);
    setBusy(true);
    try {
      setError(await onApply(parsed.value));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <Textarea
        aria-label={label}
        readOnly={!onApply}
        spellCheck={false}
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          setError(null);
        }}
        className="min-h-0 flex-1 resize-none font-mono text-[11px] leading-snug"
      />
      {onApply && (
        <div className="flex items-start gap-2">
          <Button size="sm" disabled={busy || draft === source} onClick={() => void apply()}>Apply</Button>
          {draft !== source && <Button size="sm" variant="ghost" onClick={() => setDraft(source)}>Revert</Button>}
          {error && <p role="alert" className="min-w-0 flex-1 pt-1 text-xs text-destructive">{error}</p>}
        </div>
      )}
    </div>
  );
}
