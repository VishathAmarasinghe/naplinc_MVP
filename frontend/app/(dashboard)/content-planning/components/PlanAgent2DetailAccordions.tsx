'use client';

import * as React from 'react';

import { normalizeNarrativeArcValue } from '../narrativeArcNormalize';
import type { Agent2PlanSnapshot, ContentPlanItem } from '../types';
import type { ManualContentPlanPostInput } from '@/services/contentPlanningApi';
import {
  FilePlusIcon,
  NetworkIcon,
  PencilIcon,
  RouteIcon,
  SparklesIcon,
  TagIcon,
  Trash2Icon,
  TriangleAlertIcon,
} from 'lucide-react';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { OptionSelect } from '@/components/ui/option-select';
import { Textarea } from '@/components/ui/textarea';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

const POST_TYPE_OPTIONS = [
  { value: 'text', label: 'Text' },
  { value: 'carousel', label: 'Carousel' },
  { value: 'question', label: 'Question' },
];

function humanizeKey(k: string): string {
  return k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Title-style chip labels: `in_progress` → `In Progress`, `carousel` → `Carousel`. */
function formatChipLabel(raw: string): string {
  const s = raw.replace(/_/g, ' ').trim();
  if (!s) return s;
  return s
    .split(/\s+/)
    .map((w) => (w.length ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w))
    .join(' ');
}

function capitalizePhaseHeading(s: string): string {
  const t = s.trim();
  if (!t) return t;
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function summarizeUnknown(x: unknown): string {
  if (x === null || x === undefined) return '';
  if (typeof x === 'string' || typeof x === 'number' || typeof x === 'boolean') return String(x);
  if (Array.isArray(x)) return x.map(summarizeUnknown).filter(Boolean).join(' · ');
  if (typeof x === 'object') {
    return Object.entries(x as Record<string, unknown>)
      .filter(([, v]) => v !== null && v !== undefined && v !== '')
      .map(([k, v]) => {
        if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
          return `${humanizeKey(k)}: ${v}`;
        }
        return '';
      })
      .filter(Boolean)
      .join(' · ');
  }
  return '';
}

function PreferenceRow({
  icon,
  label,
  children,
}: {
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
}) {
  if (children == null) return null;
  return (
    <div className="flex gap-4 items-start py-3 border-b last:border-b-0">
      <div className="w-7 h-7 rounded-xl shrink-0 flex items-center justify-center bg-primary/10 text-primary">
        {icon}
      </div>
      <div className="flex flex-col gap-0.5 min-w-0 flex-1">
        <span className="text-xs text-muted-foreground font-medium">{label}</span>
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}

/** Flat label + value rows for post bodies (no icon tiles). */
function renderPlainDetailFields(obj: Record<string, unknown>, keys: readonly string[]) {
  const rows: React.ReactNode[] = [];
  for (const k of keys) {
    const v = obj[k];
    if (v === undefined || v === null || v === '') continue;
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
      rows.push(
        <div className="flex flex-col gap-0.5" key={k}>
          <span className="text-xs text-muted-foreground font-semibold">{humanizeKey(k)}</span>
          <p className="text-sm text-foreground leading-relaxed">{String(v)}</p>
        </div>,
      );
    }
  }
  if (!rows.length) return null;
  return <div className="flex flex-col gap-3">{rows}</div>;
}

function renderOutlineList(value: unknown) {
  if (!Array.isArray(value) || value.length === 0) return null;
  const rows = value.filter((x) => x && typeof x === 'object') as Record<string, unknown>[];
  if (!rows.length) return null;
  return (
    <div className="flex flex-col gap-3">
      {rows.map((row, i) => (
        <div className="flex flex-col gap-1" key={i}>
          <h6 className="text-sm font-semibold text-foreground">
            {typeof row.section === 'string' ? row.section : `Section ${i + 1}`}
          </h6>
          <p className="text-sm text-muted-foreground leading-relaxed">
            {typeof row.details === 'string' ? row.details : summarizeUnknown(row)}
          </p>
        </div>
      ))}
    </div>
  );
}

function renderStringList(value: unknown) {
  if (!Array.isArray(value) || value.length === 0) return null;
  if (!value.every((x) => typeof x === 'string' || typeof x === 'number')) return null;
  return (
    <ul className="flex flex-col gap-1.5 m-0 pl-4.5 list-disc">
      {value.map((v, i) => (
        <li className="text-sm text-foreground leading-relaxed" key={i}>
          {String(v)}
        </li>
      ))}
    </ul>
  );
}

function renderChipList(value: unknown) {
  if (!Array.isArray(value) || value.length === 0) return null;
  if (!value.every((x) => typeof x === 'string' || typeof x === 'number')) return null;
  return (
    <div className="flex gap-1.5 flex-wrap">
      {value.map((v, i) => (
        <Badge variant="outline" className="border-primary/40 text-primary font-medium" key={i}>
          {formatChipLabel(String(v))}
        </Badge>
      ))}
    </div>
  );
}

/** Renders nested objects/arrays as readable sections — never raw JSON. */
function renderStructuredValue(value: unknown, depth = 0): React.ReactNode {
  if (value === null || value === undefined || value === '') return null;
  if (depth > 8) {
    return <p className="text-sm text-muted-foreground">…</p>;
  }

  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return (
      <p className="text-sm text-foreground whitespace-pre-wrap leading-relaxed">{String(value)}</p>
    );
  }

  if (Array.isArray(value)) {
    if (value.length === 0) return null;
    if (value.every((x) => typeof x === 'string' || typeof x === 'number')) {
      return renderStringList(value);
    }
    const maybeOutline = value.every(
      (x) =>
        x && typeof x === 'object' && ('section' in (x as object) || 'details' in (x as object)),
    );
    if (maybeOutline) return renderOutlineList(value);

    return (
      <div className="flex flex-col gap-2.5">
        {value.map((item, i) => (
          <div className="py-0.5" key={i}>
            {typeof item === 'object' && item !== null ? (
              renderStructuredObject(item as Record<string, unknown>, depth + 1)
            ) : (
              <p className="text-sm text-foreground leading-relaxed">{String(item)}</p>
            )}
          </div>
        ))}
      </div>
    );
  }

  if (typeof value === 'object') {
    return renderStructuredObject(value as Record<string, unknown>, depth + 1);
  }

  return null;
}

function renderStructuredObject(obj: Record<string, unknown>, depth: number): React.ReactNode {
  const entries = Object.entries(obj).filter(([, v]) => v !== undefined && v !== null && v !== '');
  if (!entries.length) return null;

  return (
    <div className="flex flex-col gap-2.5">
      {entries.map(([k, v]) => {
        const node = renderStructuredValue(v, depth);
        if (node === null) return null;
        return (
          <div className="flex flex-col gap-1" key={k}>
            <span className="text-xs text-muted-foreground font-semibold">{humanizeKey(k)}</span>
            <div className="sm:pl-1">{node}</div>
          </div>
        );
      })}
    </div>
  );
}

export function PlanAgent2StrategyPanel({
  strategy,
  embedded = false,
  editable = false,
  activeEditor,
  onStartEdit,
  onCommitField,
}: {
  strategy: Record<string, unknown> | null | undefined;
  /** When true, no outer border/shadow — use inside a parent card with dividers. */
  embedded?: boolean;
  editable?: boolean;
  activeEditor?: string | null;
  onStartEdit?: (key: string) => void;
  onCommitField?: (key: string, value: unknown) => void;
}) {
  if (!strategy || typeof strategy !== 'object' || Object.keys(strategy).length === 0) {
    const emptyBody = (
      <p className="text-sm text-muted-foreground leading-relaxed">
        No strategy payload is stored for this plan yet. Run the planner to populate pillars, tone,
        and narrative arc.
      </p>
    );
    if (embedded) {
      return (
        <div className="@4xl/plan:sticky @4xl/plan:top-4 self-start @4xl/plan:max-h-[calc(100svh-7.5rem)] @4xl/plan:overflow-y-auto w-full">
          <span className="text-xs tracking-wide uppercase text-muted-foreground font-semibold block mb-2">
            Strategy
          </span>
          {emptyBody}
        </div>
      );
    }
    return (
      <div className="bg-card text-card-foreground p-4 rounded-xl border @4xl/plan:sticky @4xl/plan:top-4 self-start @4xl/plan:max-h-[calc(100svh-7.5rem)] @4xl/plan:overflow-y-auto shadow-sm">
        {emptyBody}
      </div>
    );
  }

  const header = (
    <div className={cn(embedded ? 'px-0 pb-3 border-b' : 'px-4 py-3 border-b bg-primary/8')}>
      <div className="flex gap-2.5 items-center">
        <h6 className="text-base font-semibold">Strategy</h6>
      </div>
      <span
        className={cn('text-xs text-muted-foreground block mt-1', embedded ? 'pl-0' : 'pl-8.5')}
      >
        Pillars, audience, tone, narrative arc, and planner reasoning
      </span>
    </div>
  );

  const body = (
    <div className={cn(embedded ? 'pt-4' : 'p-4')}>
      <StrategyPanel
        strategy={strategy}
        editable={editable}
        activeEditor={activeEditor}
        onStartEdit={onStartEdit}
        onCommitField={onCommitField}
      />
    </div>
  );

  if (embedded) {
    return (
      <div className="@4xl/plan:sticky @4xl/plan:top-4 self-start @4xl/plan:max-h-[calc(100svh-7.5rem)] @4xl/plan:overflow-y-auto w-full min-w-0">
        {header}
        {body}
      </div>
    );
  }

  return (
    <div className="bg-card text-card-foreground rounded-xl border overflow-hidden @4xl/plan:sticky @4xl/plan:top-4 self-start @4xl/plan:max-h-[calc(100svh-7.5rem)] @4xl/plan:overflow-y-auto shadow-sm">
      {header}
      {body}
    </div>
  );
}

function phaseKeySort(a: string, b: string): number {
  const ma = /^phase_(\d+)$/i.exec(a);
  const mb = /^phase_(\d+)$/i.exec(b);
  if (ma && mb) return Number(ma[1]) - Number(mb[1]);
  if (ma) return -1;
  if (mb) return 1;
  return a.localeCompare(b);
}

function formatPhaseLabel(key: string): string {
  const m = /^phase_(\d+)$/i.exec(key);
  if (m) return `Phase ${m[1]}`;
  return humanizeKey(key);
}

/**
 * Split `theme — detail`, `theme\\n\\ndetail`, or a single block into heading + body.
 */
function splitNarrativeArcLine(text: string): { theme: string; detail: string } {
  const t = text.trim();
  for (const sep of [' — ', ' – ', ' - '] as const) {
    const i = t.indexOf(sep);
    if (i > 0) {
      return {
        theme: capitalizePhaseHeading(t.slice(0, i)),
        detail: t.slice(i + sep.length).trim(),
      };
    }
  }
  const parts = t
    .split(/\r?\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length >= 2) {
    return {
      theme: capitalizePhaseHeading(parts[0]),
      detail: parts.slice(1).join('\n\n'),
    };
  }
  return { theme: '', detail: t };
}

function hasNarrativeArcContent(v: unknown): boolean {
  if (v == null) return false;
  if (typeof v === 'string' || typeof v === 'number') return String(v).trim().length > 0;
  if (Array.isArray(v)) return v.length > 0;
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return Object.keys(o).some((k) => {
      const val = o[k];
      return val != null && String(val).trim().length > 0;
    });
  }
  return false;
}

/** Object whose keys are only `phase_1` … `phase_n` — rendered as one strategy row per phase. */
function getPurePhaseObject(v: unknown): Record<string, unknown> | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  const keys = Object.keys(o);
  if (!keys.length) return null;
  if (!keys.every((k) => /^phase_\d+$/i.test(k))) return null;
  return o;
}

function PhaseLineBlock({ line }: { line: string }) {
  const { theme, detail } = splitNarrativeArcLine(line);
  if (theme && detail) {
    return (
      <div className="flex flex-col gap-1.5">
        <p className="text-sm font-semibold text-foreground">{theme}</p>
        <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-wrap">
          {detail}
        </p>
      </div>
    );
  }
  return <p className="text-sm text-foreground leading-relaxed whitespace-pre-wrap">{line}</p>;
}

function NarrativeArcBody({ value }: { value: unknown }) {
  if (typeof value === 'string' || typeof value === 'number') {
    return <PhaseLineBlock line={String(value)} />;
  }

  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const o = value as Record<string, unknown>;
    const keys = Object.keys(o).sort(phaseKeySort);
    if (!keys.length) return null;
    return (
      <div className="flex flex-col gap-2.5">
        {keys
          .filter((key) => {
            const raw = o[key];
            return raw != null && String(raw).trim() !== '';
          })
          .map((key) => {
            const raw = o[key];
            const line = String(raw);
            const phaseTitle = formatPhaseLabel(key);
            return (
              <div className="border text-card-foreground p-3 rounded-lg bg-primary/4" key={key}>
                <span className="text-xs tracking-wide uppercase text-primary font-semibold leading-tight block">
                  {phaseTitle}
                </span>
                <div className="mt-1">
                  <PhaseLineBlock line={line} />
                </div>
              </div>
            );
          })}
      </div>
    );
  }

  if (Array.isArray(value)) {
    return <>{renderStructuredValue(value)}</>;
  }

  return <p className="text-sm text-foreground leading-relaxed">{summarizeUnknown(value)}</p>;
}

function strategyEditorKey(field: string): string {
  return `strategy:${field}`;
}

function StrategyPanel({
  strategy,
  editable = false,
  activeEditor,
  onStartEdit,
  onCommitField,
}: {
  strategy: Record<string, unknown>;
  editable?: boolean;
  activeEditor?: string | null;
  onStartEdit?: (key: string) => void;
  onCommitField?: (key: string, value: unknown) => void;
}) {
  const pillars = strategy.content_pillars;
  const arcRaw = normalizeNarrativeArcValue(strategy.narrative_arc);
  const purePhases = getPurePhaseObject(arcRaw);

  const renderEditableText = (field: string, value: unknown, multiline = true, minRows = 2) => {
    const key = strategyEditorKey(field);
    const isOpen = editable && activeEditor === key;
    if (isOpen) {
      return (
        <Textarea
          rows={multiline ? minRows : 1}
          defaultValue={String(value ?? '')}
          autoFocus
          onBlur={(e) => onCommitField?.(field, e.target.value)}
        />
      );
    }
    return (
      <div className="flex gap-1 items-center">
        <p className="text-sm text-foreground leading-relaxed whitespace-pre-wrap">
          {String(value ?? '')}
        </p>
        {editable ? (
          <Button variant="ghost" size="icon-sm" onClick={() => onStartEdit?.(key)}>
            <PencilIcon />
          </Button>
        ) : null}
      </div>
    );
  };

  const renderEditableLines = (field: string, lines: string[]) => {
    const key = strategyEditorKey(field);
    const isOpen = editable && activeEditor === key;
    if (isOpen) {
      return (
        <Textarea
          rows={3}
          defaultValue={lines.join('\n')}
          autoFocus
          onBlur={(e) => onCommitField?.(field, parseLines(e.target.value))}
        />
      );
    }
    return (
      <div className="flex gap-1 items-start">
        <div className="flex gap-1.5 flex-wrap flex-1">
          {lines.map((p, i) => (
            <Tooltip key={`${p}-${i}`} disabled={!String(p)}>
              <TooltipTrigger
                render={
                  <Badge variant="outline" className="border-primary/40 text-primary">
                    {formatChipLabel(String(p))}
                  </Badge>
                }
              />
              <TooltipContent>{String(p)}</TooltipContent>
            </Tooltip>
          ))}
        </div>
        {editable ? (
          <Button variant="ghost" size="icon-sm" onClick={() => onStartEdit?.(key)}>
            <PencilIcon />
          </Button>
        ) : null}
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-0">
      {Array.isArray(pillars) && pillars.length > 0 ? (
        <PreferenceRow icon={<NetworkIcon className="size-4" />} label="Content pillars">
          {renderEditableLines(
            'content_pillars',
            pillars.map((x) => String(x)),
          )}
        </PreferenceRow>
      ) : null}
      {strategy.audience_positioning != null && String(strategy.audience_positioning).trim() ? (
        <PreferenceRow icon={<TagIcon className="size-4" />} label="Audience positioning">
          {renderEditableText('audience_positioning', strategy.audience_positioning)}
        </PreferenceRow>
      ) : null}
      {strategy.tone != null && String(strategy.tone).trim() ? (
        <PreferenceRow icon={<TagIcon className="size-4" />} label="Tone">
          {renderEditableText('tone', strategy.tone)}
        </PreferenceRow>
      ) : null}
      {strategy.suggested_post_count != null && String(strategy.suggested_post_count).trim() ? (
        <PreferenceRow icon={<TagIcon className="size-4" />} label="Suggested post count">
          {renderEditableText('suggested_post_count', strategy.suggested_post_count, false)}
        </PreferenceRow>
      ) : null}
      {purePhases || hasNarrativeArcContent(arcRaw) ? (
        <PreferenceRow icon={<RouteIcon className="size-4" />} label="Narrative">
          {editable ? (
            (() => {
              const key = strategyEditorKey('narrative_arc');
              const isOpen = activeEditor === key;
              const serialized =
                typeof arcRaw === 'string' ? arcRaw : JSON.stringify(arcRaw ?? {}, null, 2);
              if (isOpen) {
                return (
                  <Textarea
                    rows={4}
                    defaultValue={serialized}
                    autoFocus
                    onBlur={(e) => {
                      const raw = e.target.value.trim();
                      if (!raw) {
                        onCommitField?.('narrative_arc', '');
                        return;
                      }
                      try {
                        onCommitField?.('narrative_arc', JSON.parse(raw));
                      } catch {
                        onCommitField?.('narrative_arc', raw);
                      }
                    }}
                  />
                );
              }
              return (
                <div className="flex flex-col gap-1">
                  {purePhases ? (
                    <div className="flex flex-col gap-3">
                      {Object.keys(purePhases)
                        .sort(phaseKeySort)
                        .filter((key) => {
                          const raw = purePhases[key];
                          return raw != null && String(raw).trim() !== '';
                        })
                        .map((key) => (
                          <div className="border-l-2 border-primary/40 pl-3 py-0.5" key={key}>
                            <span className="text-xs text-primary font-semibold block mb-1">
                              {formatPhaseLabel(key)}
                            </span>
                            <PhaseLineBlock line={String(purePhases[key])} />
                          </div>
                        ))}
                    </div>
                  ) : (
                    <NarrativeArcBody value={arcRaw} />
                  )}
                  <div>
                    <Button variant="ghost" size="icon-sm" onClick={() => onStartEdit?.(key)}>
                      <PencilIcon />
                    </Button>
                  </div>
                </div>
              );
            })()
          ) : purePhases ? (
            <div className="flex flex-col gap-3">
              {Object.keys(purePhases)
                .sort(phaseKeySort)
                .filter((key) => {
                  const raw = purePhases[key];
                  return raw != null && String(raw).trim() !== '';
                })
                .map((key) => (
                  <div className="border-l-2 border-primary/40 pl-3 py-0.5" key={key}>
                    <span className="text-xs text-primary font-semibold block mb-1">
                      {formatPhaseLabel(key)}
                    </span>
                    <PhaseLineBlock line={String(purePhases[key])} />
                  </div>
                ))}
            </div>
          ) : (
            <NarrativeArcBody value={arcRaw} />
          )}
        </PreferenceRow>
      ) : null}
      {strategy.reasoning != null && String(strategy.reasoning).trim() ? (
        <PreferenceRow icon={<SparklesIcon className="size-4" />} label="Planner reasoning">
          {renderEditableText('reasoning', strategy.reasoning)}
        </PreferenceRow>
      ) : null}
    </div>
  );
}

const POST_SUMMARY_KEYS = [
  'pillar',
  'narrative_phase',
  'goal',
  'target_pain_point',
  'angle',
  'hook',
] as const;

function postSectionTitle(text: string) {
  return <h6 className="text-sm font-semibold text-foreground">{text}</h6>;
}

function sectionTitleWithEdit(text: string, editable: boolean, onEdit?: () => void) {
  return (
    <div className="flex gap-1.5 items-center">
      {postSectionTitle(text)}
      {editable ? (
        <Button variant="ghost" size="icon-sm" onClick={onEdit}>
          <PencilIcon />
        </Button>
      ) : null}
    </div>
  );
}

function postIndentedBlock(children: React.ReactNode) {
  if (children == null) return null;
  return <div className="mt-1.5">{children}</div>;
}

function parseLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean);
}

function asPrettyText(value: unknown): string {
  if (value == null) return '';
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map((x) => String(x)).join('\n');
  if (typeof value === 'object') return JSON.stringify(value, null, 2);
  return String(value);
}

function parseMaybeJson(text: string): unknown {
  const t = text.trim();
  if (!t) return undefined;
  if ((t.startsWith('{') && t.endsWith('}')) || (t.startsWith('[') && t.endsWith(']'))) {
    try {
      return JSON.parse(t);
    } catch {
      return t;
    }
  }
  return t;
}

function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/**
 * Immutable set inside an object/array tree. `segments` alternates keys and numeric indices into arrays.
 * Example: `{ a: [{ b: 1 }] }` path `["a", 0, "b"]`.
 */
function setDeep(root: unknown, segments: PropertyKey[], nextLeaf: unknown): unknown {
  if (segments.length === 0) return nextLeaf;

  const [headRaw, ...rest] = segments;
  if (Array.isArray(root)) {
    const idx = typeof headRaw === 'number' ? headRaw : Number(headRaw);
    if (!Number.isFinite(idx)) return root;
    const copy = [...root];
    const prev = copy[idx];
    copy[idx] = rest.length === 0 ? nextLeaf : setDeep(prev, rest, nextLeaf);
    return copy;
  }

  if (root && typeof root === 'object') {
    const o = root as Record<string, unknown>;
    const head =
      typeof headRaw === 'string' || typeof headRaw === 'number' ? headRaw : String(headRaw);
    const prev = o[head as string];
    return {
      ...o,
      [head as string]: rest.length === 0 ? nextLeaf : setDeep(prev, rest, nextLeaf),
    };
  }

  if (segments.length === 1) return { [headRaw as PropertyKey]: nextLeaf };

  const head =
    typeof headRaw === 'string' || typeof headRaw === 'number' ? headRaw : String(headRaw);
  const inner = setDeep(undefined, rest, nextLeaf);
  return { [head as PropertyKey]: inner };
}

function immutableSetNested(
  container: Record<string, unknown>,
  topKey: 'format_spec' | 'design_spec',
  segments: PropertyKey[],
  leaf: unknown,
): Record<string, unknown> {
  const currentRoot = container[topKey];
  const base = cloneJson(currentRoot ?? {});
  const merged = setDeep(base, segments, leaf) as Record<string, unknown>;
  return { ...container, [topKey]: merged };
}

/** Active editor key for one combined textarea under format_spec/design_spec. */
function subtreeEditorKey(
  postIndex: number,
  topField: 'format_spec' | 'design_spec',
  path: PropertyKey[],
): string {
  const pathStr = path.map((p) => String(p)).join('|');
  return `${postIndex}:${topField}:blob:${pathStr}`;
}

function isOnlyStringNumberArray(arr: unknown[]): arr is Array<string | number> {
  return arr.every((x) => typeof x === 'string' || typeof x === 'number');
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

/**
 * Value we can flatten into one multiline textarea:
 * - primitives
 * - arrays of string/number (one line per item)
 * - shallow objects where **every** value is an array of string/number only (e.g. line_pattern + formatting_rules).
 *
 * We intentionally do **not** combine objects whose values are only scalars (typical `design_spec`: visual_style,
 * layout as strings) — those recurse so each sub-topic keeps its own edit control. Mixed scalar + array at the
 * same object also recurses so fields stay separate.
 */
function isCombinedEditableSubtree(value: unknown): boolean {
  if (value === null || value === undefined || value === '') return false;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean')
    return true;
  if (Array.isArray(value)) return isOnlyStringNumberArray(value);

  if (isPlainObject(value)) {
    const vals = Object.values(value).filter((v) => v !== undefined && v !== null && v !== '');
    if (!vals.length) return false;
    // Nested records → walk via `EditableSubtreeBlocks`, do not stringify into one textarea.
    if (vals.some((v) => isPlainObject(v))) return false;
    // Design-style objects: only strings/numbers/booleans → one editor per field.
    if (
      vals.every((v) => typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean')
    ) {
      return false;
    }
    const hasScalar = vals.some(
      (v) => typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean',
    );
    const hasArray = vals.some((v) => Array.isArray(v));
    if (hasScalar && hasArray) return false;
    return vals.every(
      (v) =>
        typeof v === 'string' ||
        typeof v === 'number' ||
        typeof v === 'boolean' ||
        (Array.isArray(v) && isOnlyStringNumberArray(v)),
    );
  }
  return false;
}

function subtreeToCombinedText(value: unknown): string {
  if (value === null || value === undefined || value === '') return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value))
    return value
      .map((x) => String(x).trim())
      .filter(Boolean)
      .join('\n');

  const o = value as Record<string, unknown>;
  const lines: string[] = [];
  for (const [, v] of Object.entries(o)) {
    if (v === undefined || v === null || v === '') continue;
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
      lines.push(String(v));
    } else if (Array.isArray(v) && isOnlyStringNumberArray(v)) {
      for (const item of v) lines.push(String(item));
    }
  }
  return lines.join('\n');
}

function stripBulletPrefix(line: string): string {
  return line
    .replace(/^\s*[-•*]\s*/, '')
    .replace(/^\s*\d+[.)]\s*/, '')
    .trim();
}

function combinedTextToSubtree(original: unknown, text: string): unknown {
  const normalized = text.replace(/\r\n/g, '\n');
  const lines = normalized
    .split('\n')
    .map((l) => stripBulletPrefix(l))
    .filter((l) => l.length > 0);

  if (original === null || original === undefined) return normalized.trimEnd();

  if (typeof original === 'string') return normalized.trimEnd();
  if (typeof original === 'number') {
    const n = Number(lines[0] ?? '');
    return Number.isFinite(n) ? n : original;
  }
  if (typeof original === 'boolean') {
    const low = (lines[0] ?? '').trim().toLowerCase();
    if (low === 'true') return true;
    if (low === 'false') return false;
    return original;
  }

  if (Array.isArray(original)) {
    if (!original.length) return lines;
    if (typeof original[0] === 'number') {
      return lines.map((l) => {
        const n = Number(l);
        return Number.isFinite(n) ? n : l;
      });
    }
    return lines;
  }

  if (typeof original === 'object') {
    const o = original as Record<string, unknown>;
    const orderedKeys = Object.keys(o).filter(
      (k) => o[k] !== undefined && o[k] !== null && o[k] !== '',
    );
    let i = 0;
    const next: Record<string, unknown> = { ...o };

    for (const key of orderedKeys) {
      const v = o[key];
      if (typeof v === 'string') {
        if (orderedKeys.length === 1) {
          next[key] = normalized.trimEnd();
          return next;
        }
        if (i < lines.length) next[key] = lines[i++];
      } else if (typeof v === 'number') {
        if (i < lines.length) {
          const n = Number(lines[i]);
          next[key] = Number.isFinite(n) ? n : lines[i];
          i += 1;
        }
      } else if (typeof v === 'boolean') {
        if (i < lines.length) {
          const low = lines[i].toLowerCase();
          next[key] = low === 'true' ? true : low === 'false' ? false : v;
          i += 1;
        }
      } else if (Array.isArray(v) && isOnlyStringNumberArray(v)) {
        const count = Math.max(v.length, 1);
        const slice =
          orderedKeys.length === 1
            ? lines.slice(i)
            : lines.slice(i, Math.min(lines.length, i + count));
        i += slice.length;
        const firstType = v[0];
        if (!v.length || typeof firstType === 'string') {
          next[key] = slice.length ? slice : [];
        } else {
          next[key] = slice.map((l) => {
            const n = Number(l);
            return Number.isFinite(n) ? n : l;
          });
        }
      }
    }
    return next;
  }

  return normalized.trimEnd();
}

/** One textarea per subtree that groups related lines (e.g. Text → line pattern + rules). */
function EditableSubtreeBlocks({
  value,
  editable,
  postIndex,
  topField,
  path,
  depth,
  activeEditor,
  onStartEdit,
  onCommitNested,
  /** When true, combined-mode pencil is not rendered here — parent shows it beside the subsection title. */
  suppressCombinedEditButton = false,
}: {
  value: unknown;
  editable: boolean;
  postIndex: number;
  topField: 'format_spec' | 'design_spec';
  path: PropertyKey[];
  depth: number;
  activeEditor: string | null;
  onStartEdit: (compoundKey: string) => void;
  onCommitNested: (segments: PropertyKey[], next: unknown) => void;
  suppressCombinedEditButton?: boolean;
}): React.ReactNode {
  if (value === undefined || value === null || value === '') return null;

  if (editable && isCombinedEditableSubtree(value)) {
    const key = subtreeEditorKey(postIndex, topField, path);
    const isOpen = activeEditor === key;
    const blob = subtreeToCombinedText(value);

    return (
      <div className="flex flex-col gap-1" style={{ paddingLeft: depth * 8 }}>
        {!isOpen ? (
          suppressCombinedEditButton ? (
            <div className="min-w-0 **:whitespace-pre-wrap">{renderStructuredValue(value)}</div>
          ) : (
            <div className="flex gap-1.5 items-start">
              <div className="flex-1 min-w-0 **:whitespace-pre-wrap">
                {renderStructuredValue(value)}
              </div>
              <Button
                variant="ghost"
                size="icon-sm"
                className="-mt-0.5"
                onClick={() => onStartEdit(key)}
              >
                <PencilIcon />
              </Button>
            </div>
          )
        ) : (
          <Textarea
            rows={4}
            defaultValue={blob}
            autoFocus
            placeholder="Edit all lines in this subsection"
            onBlur={(e) => onCommitNested(path, combinedTextToSubtree(value, e.target.value))}
          />
        )}
      </div>
    );
  }

  if (Array.isArray(value)) {
    if (!editable) {
      return <div style={{ paddingLeft: depth * 8 }}>{renderStructuredValue(value)}</div>;
    }
    return (
      <div className="flex flex-col gap-2.5" style={{ paddingLeft: depth * 8 }}>
        {value.map((item, idx) => (
          <EditableSubtreeBlocks
            key={idx}
            value={item}
            editable={editable}
            postIndex={postIndex}
            topField={topField}
            path={[...path, idx]}
            depth={depth + 1}
            activeEditor={activeEditor}
            onStartEdit={onStartEdit}
            onCommitNested={onCommitNested}
          />
        ))}
      </div>
    );
  }

  if (typeof value === 'object') {
    const o = value as Record<string, unknown>;
    const entries = Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '');
    if (!entries.length) return null;

    return (
      <div className={cn('flex flex-col gap-3', depth ? 'pl-2' : 'pl-0')}>
        {entries.map(([k, v]) => {
          const childPath = [...path, k];
          const editBesideTitle = editable && isCombinedEditableSubtree(v);
          const childKey = subtreeEditorKey(postIndex, topField, childPath);
          const titleRowOpen = activeEditor === childKey;

          return (
            <div className="flex flex-col gap-1" key={k}>
              <div className="flex gap-1.5 items-center flex-wrap">
                <span className="text-xs text-muted-foreground font-semibold">
                  {humanizeKey(k)}
                </span>
                {editBesideTitle && !titleRowOpen ? (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => onStartEdit(childKey)}
                    aria-label={`Edit ${humanizeKey(k)}`}
                  >
                    <PencilIcon />
                  </Button>
                ) : null}
              </div>
              <EditableSubtreeBlocks
                value={v}
                editable={editable}
                postIndex={postIndex}
                topField={topField}
                path={childPath}
                depth={depth + 1}
                activeEditor={activeEditor}
                onStartEdit={onStartEdit}
                onCommitNested={onCommitNested}
                suppressCombinedEditButton={editBesideTitle}
              />
            </div>
          );
        })}
      </div>
    );
  }

  return <div style={{ paddingLeft: depth * 8 }}>{renderStructuredValue(value)}</div>;
}

function PostDetailBody({
  post,
  editable = false,
  postIndex = -1,
  activeEditor,
  onStartEdit,
  onCommitField,
  onCommitNested,
}: {
  post: Record<string, unknown>;
  editable?: boolean;
  postIndex?: number;
  activeEditor?: string | null;
  onStartEdit?: (key: string, value?: string) => void;
  onCommitField?: (field: string, value: unknown) => void;
  /** Merge a leaf (`segments`) inside `format_spec` or `design_spec`. */
  onCommitNested?: (
    rootField: 'format_spec' | 'design_spec',
    segments: PropertyKey[],
    leaf: unknown,
  ) => void;
}) {
  const summary = renderPlainDetailFields(post, [...POST_SUMMARY_KEYS]);
  const hookVars = post.hook_variations;
  const outline = post.content_outline;
  const keyPoints = post.key_points;
  const supporting = post.supporting_ideas;
  const formatSpec = post.format_spec;
  const designSpec = post.design_spec;
  const cta = post.cta;
  const why = post.why_this_format;
  const knowledge = post.knowledge_used;
  const linkedInType = typeof post.type === 'string' && post.type.trim() ? post.type.trim() : '';
  const currentEditor = (field: string) => activeEditor === `${postIndex}:${field}`;

  return (
    <div className="flex flex-col gap-4.5">
      {linkedInType ? (
        <div className="flex gap-1.5 items-center justify-start flex-wrap mt-1">
          {sectionTitleWithEdit('LinkedIn post format', editable, () =>
            onStartEdit?.(`${postIndex}:type`, linkedInType),
          )}
          {editable && currentEditor('type') ? (
            <OptionSelect
              aria-label="LinkedIn post format"
              size="sm"
              options={POST_TYPE_OPTIONS}
              value={String(post.type ?? 'text').toLowerCase()}
              onValueChange={(type) => onCommitField?.('type', type)}
            />
          ) : (
            <p className="text-sm font-semibold text-primary">
              {formatChipLabel(linkedInType)} Post
            </p>
          )}
        </div>
      ) : null}

      {summary ? (
        <div className="flex flex-col gap-2">
          {postSectionTitle('Plan overview')}
          <div className="flex flex-col gap-2">
            {POST_SUMMARY_KEYS.map((key) => {
              const raw = post[key];
              if (raw == null || String(raw).trim() === '') return null;
              const field = String(key);
              return (
                <div className="flex flex-col gap-0.5" key={field}>
                  <div className="flex gap-1 items-center">
                    <span className="text-xs text-muted-foreground font-semibold">
                      {humanizeKey(field)}
                    </span>
                    {editable ? (
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => onStartEdit?.(`${postIndex}:${field}`, String(raw))}
                      >
                        <PencilIcon />
                      </Button>
                    ) : null}
                  </div>
                  {editable && currentEditor(field) ? (
                    <Textarea
                      rows={field === 'angle' ? 2 : 1}
                      defaultValue={String(raw)}
                      autoFocus
                      onBlur={(e) => onCommitField?.(field, e.target.value)}
                    />
                  ) : (
                    <p className="text-sm text-foreground leading-relaxed">{String(raw)}</p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {Array.isArray(hookVars) && hookVars.length > 0 ? (
        <div className="flex flex-col gap-2">
          {sectionTitleWithEdit('Hook variations', editable, () =>
            onStartEdit?.(`${postIndex}:hook_variations`, asPrettyText(hookVars)),
          )}
          {editable && currentEditor('hook_variations') ? (
            <Textarea
              rows={3}
              defaultValue={asPrettyText(hookVars)}
              autoFocus
              onBlur={(e) => onCommitField?.('hook_variations', parseLines(e.target.value))}
            />
          ) : (
            postIndentedBlock(renderStringList(hookVars) ?? renderChipList(hookVars))
          )}
        </div>
      ) : null}

      {outline != null && Array.isArray(outline) && outline.length > 0 ? (
        <div className="flex flex-col gap-2">
          {sectionTitleWithEdit('Content outline', editable, () =>
            onStartEdit?.(`${postIndex}:content_outline`, asPrettyText(outline)),
          )}
          {editable && currentEditor('content_outline') ? (
            <Textarea
              rows={4}
              defaultValue={asPrettyText(outline)}
              autoFocus
              onBlur={(e) => onCommitField?.('content_outline', parseMaybeJson(e.target.value))}
            />
          ) : (
            postIndentedBlock(renderOutlineList(outline))
          )}
        </div>
      ) : null}

      {Array.isArray(keyPoints) && keyPoints.length > 0 ? (
        <div className="flex flex-col gap-2">
          {sectionTitleWithEdit('Key points', editable, () =>
            onStartEdit?.(`${postIndex}:key_points`, asPrettyText(keyPoints)),
          )}
          {editable && currentEditor('key_points') ? (
            <Textarea
              rows={3}
              defaultValue={asPrettyText(keyPoints)}
              autoFocus
              onBlur={(e) => onCommitField?.('key_points', parseLines(e.target.value))}
            />
          ) : (
            postIndentedBlock(renderChipList(keyPoints) ?? renderStringList(keyPoints))
          )}
        </div>
      ) : null}

      {supporting != null &&
      (Array.isArray(supporting)
        ? supporting.length > 0
        : typeof supporting === 'object'
          ? Object.keys(supporting as object).length > 0
          : String(supporting).trim().length > 0) ? (
        <div className="flex flex-col gap-2">
          {sectionTitleWithEdit('Supporting ideas', editable, () =>
            onStartEdit?.(`${postIndex}:supporting_ideas`, asPrettyText(supporting)),
          )}
          {editable && currentEditor('supporting_ideas') ? (
            <Textarea
              rows={3}
              defaultValue={asPrettyText(supporting)}
              autoFocus
              onBlur={(e) => onCommitField?.('supporting_ideas', parseMaybeJson(e.target.value))}
            />
          ) : (
            postIndentedBlock(renderStringList(supporting) ?? renderStructuredValue(supporting))
          )}
        </div>
      ) : null}

      {formatSpec != null && typeof formatSpec === 'object' ? (
        <div className="flex flex-col gap-2">
          {postSectionTitle('Format-specific plan')}
          <span className="text-xs text-muted-foreground block -mt-0.5">
            Slides, beats, layout, and other details for this format.
          </span>
          {postIndentedBlock(
            editable && onCommitNested ? (
              <EditableSubtreeBlocks
                value={formatSpec}
                editable={Boolean(editable)}
                postIndex={postIndex}
                topField="format_spec"
                path={[]}
                depth={0}
                activeEditor={activeEditor ?? null}
                onStartEdit={(compoundKey) => onStartEdit?.(compoundKey)}
                onCommitNested={(segments, leaf) => onCommitNested('format_spec', segments, leaf)}
              />
            ) : (
              renderStructuredValue(formatSpec)
            ),
          )}
        </div>
      ) : null}

      {designSpec != null && typeof designSpec === 'object' ? (
        <div className="flex flex-col gap-2">
          {postSectionTitle('Design direction')}
          {postIndentedBlock(
            editable && onCommitNested ? (
              <EditableSubtreeBlocks
                value={designSpec}
                editable={Boolean(editable)}
                postIndex={postIndex}
                topField="design_spec"
                path={[]}
                depth={0}
                activeEditor={activeEditor ?? null}
                onStartEdit={(compoundKey) => onStartEdit?.(compoundKey)}
                onCommitNested={(segments, leaf) => onCommitNested('design_spec', segments, leaf)}
              />
            ) : (
              renderStructuredValue(designSpec)
            ),
          )}
        </div>
      ) : null}

      {cta != null && String(cta).trim() ? (
        <div className="flex flex-col gap-1.5">
          {sectionTitleWithEdit('Call to action', editable, () =>
            onStartEdit?.(`${postIndex}:cta`, String(cta)),
          )}
          {editable && currentEditor('cta') ? (
            <Textarea
              rows={2}
              defaultValue={String(cta)}
              autoFocus
              onBlur={(e) => onCommitField?.('cta', e.target.value)}
            />
          ) : (
            <p className="text-sm text-foreground leading-relaxed">{String(cta)}</p>
          )}
        </div>
      ) : null}

      {why != null && String(why).trim() ? (
        <div className="flex flex-col gap-1.5">
          {sectionTitleWithEdit('Why this format', editable, () =>
            onStartEdit?.(`${postIndex}:why_this_format`, String(why)),
          )}
          {editable && currentEditor('why_this_format') ? (
            <Textarea
              rows={2}
              defaultValue={String(why)}
              autoFocus
              onBlur={(e) => onCommitField?.('why_this_format', e.target.value)}
            />
          ) : (
            <p className="text-sm text-foreground leading-relaxed">{String(why)}</p>
          )}
        </div>
      ) : null}

      {knowledge != null &&
      (Array.isArray(knowledge)
        ? knowledge.length > 0
        : typeof knowledge === 'string'
          ? knowledge.trim().length > 0
          : typeof knowledge === 'object' && Object.keys(knowledge as object).length > 0) ? (
        <div className="flex flex-col gap-2">
          {sectionTitleWithEdit('Knowledge used', editable, () =>
            onStartEdit?.(`${postIndex}:knowledge_used`, asPrettyText(knowledge)),
          )}
          {editable && currentEditor('knowledge_used') ? (
            <Textarea
              rows={4}
              defaultValue={asPrettyText(knowledge)}
              autoFocus
              onBlur={(e) => onCommitField?.('knowledge_used', parseMaybeJson(e.target.value))}
            />
          ) : (
            postIndentedBlock(
              renderStringList(knowledge) ??
                renderChipList(knowledge) ??
                renderStructuredValue(knowledge),
            )
          )}
        </div>
      ) : null}
    </div>
  );
}

export function extractPostsArray(
  agent2: Agent2PlanSnapshot | undefined,
): Record<string, unknown>[] {
  if (!agent2?.posts || typeof agent2.posts !== 'object') return [];
  const root = agent2.posts as Record<string, unknown>;
  const inner = root.posts;
  if (Array.isArray(inner))
    return inner.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object');
  if (inner && typeof inner === 'object') {
    const nested = (inner as Record<string, unknown>).posts;
    if (Array.isArray(nested)) {
      return nested.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object');
    }
  }
  return [];
}

type EditablePost = ManualContentPlanPostInput & { id: string };

function toEditablePost(post: Record<string, unknown>, index: number): EditablePost {
  const title = typeof post.title === 'string' ? post.title : `Post ${index + 1}`;
  const typeRaw = typeof post.type === 'string' ? post.type.toLowerCase() : 'text';
  const type: ManualContentPlanPostInput['type'] =
    typeRaw === 'carousel' || typeRaw === 'question' ? typeRaw : 'text';
  return {
    ...post,
    id: `post-${index}-${title}`,
    title,
    type,
    angle: typeof post.angle === 'string' ? post.angle : '',
    goal: typeof post.goal === 'string' ? post.goal : '',
    hook: typeof post.hook === 'string' ? post.hook : '',
    cta: typeof post.cta === 'string' ? post.cta : '',
    why_this_format: typeof post.why_this_format === 'string' ? post.why_this_format : '',
    description: typeof post.description === 'string' ? post.description : '',
  };
}

export function editablePostsFromAgent2(agent2: Agent2PlanSnapshot | undefined): EditablePost[] {
  return extractPostsArray(agent2).map(toEditablePost);
}

const ACCORDION_ITEM_CLASS = 'rounded-xl border bg-card px-4 not-last:border-b';
/** The rows below set their own spacing, so drop the default paragraph margins. */
const ACCORDION_CONTENT_CLASS = 'pb-4 [&_p:not(:last-child)]:mb-0';

export function PlanAgent2DetailAccordions({
  agent2,
  workflowItems,
  manualEditMode = false,
  editablePosts = [],
  onChangePost,
  onDeletePost,
  onAddPost,
  hasUnsavedChanges = false,
}: {
  agent2: Agent2PlanSnapshot | undefined;
  workflowItems?: ContentPlanItem[];
  manualEditMode?: boolean;
  editablePosts?: EditablePost[];
  onChangePost?: (index: number, post: EditablePost) => void;
  onDeletePost?: (index: number) => void;
  onAddPost?: () => void;
  hasUnsavedChanges?: boolean;
}) {
  const posts = manualEditMode ? editablePosts : extractPostsArray(agent2);
  const hasTrace = Array.isArray(agent2?.routerTrace) && agent2.routerTrace.length > 0;
  const hasErrors = Array.isArray(agent2?.errors) && agent2.errors.length > 0;
  const [activeEditor, setActiveEditor] = React.useState<string | null>(null);

  if (!manualEditMode && posts.length === 0 && !hasTrace && !hasErrors) {
    return (
      <p className="text-sm text-muted-foreground leading-relaxed">
        Post-level outlines and format details will appear here after a successful run. Strategy and
        reasoning are in the column on the right.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <Accordion multiple className="gap-4">
        {posts.map((post, index) => {
          const title =
            typeof post.title === 'string' && post.title.trim()
              ? post.title.trim()
              : `Post ${index + 1}`;
          const typ = typeof post.type === 'string' ? post.type : 'Post';
          const goal = typeof post.goal === 'string' ? post.goal : '';
          const angle = typeof post.angle === 'string' ? post.angle : '';
          const wf = workflowItems?.[index];

          const editable = manualEditMode && onChangePost;
          return (
            <AccordionItem
              key={`${title}-${index}`}
              value={`${title}-${index}`}
              className={ACCORDION_ITEM_CLASS}
            >
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <AccordionTrigger className="gap-3 py-4 hover:no-underline">
                    <FilePlusIcon className="mt-0.5 size-5 shrink-0 text-primary" />
                    <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                      <span className="text-base font-semibold">{title}</span>
                      {angle ? (
                        <span className="line-clamp-2 leading-relaxed font-normal text-muted-foreground">
                          {angle}
                        </span>
                      ) : null}
                      <span className="mt-1 flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className="border-primary/40 text-primary">
                          {formatChipLabel(typ)}
                        </Badge>
                        {goal ? (
                          <Badge variant="outline" className="text-muted-foreground">
                            {formatChipLabel(goal)}
                          </Badge>
                        ) : null}
                        {wf ? <Badge variant="outline">{wf.post?.statusName ?? formatChipLabel(wf.status)}</Badge> : null}
                      </span>
                    </span>
                  </AccordionTrigger>
                </div>
                {editable ? (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="mt-3 text-destructive"
                    aria-label={`Delete ${title}`}
                    onClick={() => onDeletePost?.(index)}
                  >
                    <Trash2Icon />
                  </Button>
                ) : null}
              </div>
              <AccordionContent className={cn(ACCORDION_CONTENT_CLASS, 'border-t pt-4')}>
                <PostDetailBody
                  post={post as Record<string, unknown>}
                  editable={Boolean(editable)}
                  postIndex={index}
                  activeEditor={activeEditor}
                  onStartEdit={(key) => setActiveEditor(key)}
                  onCommitField={(field, value) => {
                    if (!editable) return;
                    onChangePost?.(index, { ...(post as EditablePost), [field]: value });
                    setActiveEditor(null);
                  }}
                  onCommitNested={(rootField, segments, leaf) => {
                    if (!editable || !rootField) return;
                    const base = post as Record<string, unknown>;
                    const merged = immutableSetNested(base, rootField, segments, leaf) as Record<
                      string,
                      unknown
                    >;
                    onChangePost?.(index, { ...(merged as EditablePost) });
                    setActiveEditor(null);
                  }}
                />
              </AccordionContent>
            </AccordionItem>
          );
        })}
      </Accordion>

      {manualEditMode ? (
        <Button variant="outline" className="self-start" onClick={onAddPost}>
          Add new post
        </Button>
      ) : null}
      {manualEditMode && hasUnsavedChanges ? (
        <p className="text-sm text-warning font-medium">(edited not saved)</p>
      ) : null}

      {agent2?.routerTrace && agent2.routerTrace.length > 0 ? (
        <Accordion>
          <AccordionItem value="routing" className={ACCORDION_ITEM_CLASS}>
            <AccordionTrigger className="items-center gap-2 py-3 hover:no-underline">
              <RouteIcon className="size-5 shrink-0" />
              Pipeline routing
            </AccordionTrigger>
            <AccordionContent className={ACCORDION_CONTENT_CLASS}>
              <div className="flex flex-col gap-2.5">
                {agent2.routerTrace.map((line, i) => (
                  <p className="text-sm text-muted-foreground leading-relaxed" key={i}>
                    {typeof line === 'string' ? line : summarizeUnknown(line)}
                  </p>
                ))}
              </div>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      ) : null}

      {agent2?.errors && agent2.errors.length > 0 ? (
        <Accordion defaultValue={['notes']}>
          <AccordionItem value="notes" className={cn(ACCORDION_ITEM_CLASS, 'border-warning/45')}>
            <AccordionTrigger className="items-center gap-2 py-3 hover:no-underline text-warning">
              <TriangleAlertIcon className="size-5 shrink-0" />
              Notes & warnings
            </AccordionTrigger>
            <AccordionContent className={ACCORDION_CONTENT_CLASS}>
              <div className="flex flex-col gap-2.5">
                {agent2.errors.map((e, i) => (
                  <p className="text-sm text-muted-foreground leading-relaxed" key={i}>
                    {typeof e === 'string' ? e : summarizeUnknown(e)}
                  </p>
                ))}
              </div>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      ) : null}
    </div>
  );
}
