"use client";

import { useMemo, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";

type FontComboboxProps = {
  label: string;
  value: string;
  options: string[];
  onChange: (family: string) => void;
  compact?: boolean;
};

export function FontCombobox({
  label,
  value,
  options,
  onChange,
  compact = false,
}: FontComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options.slice(0, 120);
    return options.filter((f) => f.toLowerCase().includes(q)).slice(0, 120);
  }, [options, query]);

  return (
    <div className={cn("space-y-1", compact ? "" : "space-y-1.5")}>
      <p
        className={cn(
          compact
            ? "text-[10px] font-medium text-muted-foreground"
            : "text-xs font-semibold text-foreground"
        )}
      >
        {label}
      </p>
      <div className="relative">
        <Button
          type="button"
          variant="outline"
          className={cn(
            "w-full justify-between px-3 font-normal hover:border-primary/40 hover:bg-primary/5",
            compact ? "h-8" : "h-9",
            open && "border-primary/50 bg-primary/5 ring-2 ring-primary/20"
          )}
          size="sm"
          aria-expanded={open}
          aria-haspopup="listbox"
          onClick={() => setOpen((prev) => !prev)}
        >
          <span className="truncate text-xs">{value}</span>
          <ChevronDown
            className={cn(
              "size-4 shrink-0 opacity-50 transition-transform",
              open && "rotate-180"
            )}
          />
        </Button>

        {open ? (
          <>
            <button
              type="button"
              className="fixed inset-0 z-40 cursor-default"
              aria-label="Close font list"
              onClick={() => setOpen(false)}
            />
            <div className="absolute top-full z-50 mt-1 w-full overflow-hidden rounded-lg border border-border bg-popover shadow-lg">
              <div className="border-b border-border p-2">
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search fonts…"
                  className="h-8 text-xs"
                  autoFocus
                />
              </div>
              <ScrollArea className="h-48">
                <ul role="listbox" className="p-1">
                  {filtered.map((name) => {
                    const selected = name === value;
                    return (
                      <li key={name} role="option" aria-selected={selected}>
                        <button
                          type="button"
                          className={cn(
                            "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs hover:bg-muted",
                            selected && "bg-primary/15 font-medium text-primary"
                          )}
                          onClick={() => {
                            onChange(name);
                            setOpen(false);
                            setQuery("");
                          }}
                        >
                          <span className="min-w-0 flex-1 truncate">{name}</span>
                          {selected ? (
                            <Check className="size-3.5 shrink-0 text-primary" />
                          ) : null}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </ScrollArea>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
