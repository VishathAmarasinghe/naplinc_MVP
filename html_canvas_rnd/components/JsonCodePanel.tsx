"use client";

import { useCallback, useState } from "react";

type JsonCodePanelProps = {
  title: string;
  description?: string;
  value: string;
  emptyPlaceholder?: string;
  className?: string;
};

export function JsonCodePanel({
  title,
  description,
  value,
  emptyPlaceholder = "// No JSON yet",
  className = "",
}: JsonCodePanelProps) {
  const [copied, setCopied] = useState(false);

  const onCopy = useCallback(async () => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }, [value]);

  return (
    <div className={`flex min-h-0 min-w-0 flex-col gap-2 ${className}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-xs font-semibold text-slate-900">{title}</h3>
          {description ? (
            <p className="mt-0.5 text-[11px] text-slate-500">{description}</p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={() => void onCopy()}
          disabled={!value}
          className="shrink-0 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="min-h-[120px] flex-1 overflow-auto rounded-lg bg-slate-950 p-3 text-[11px] leading-relaxed text-slate-100">
        {value || emptyPlaceholder}
      </pre>
    </div>
  );
}
