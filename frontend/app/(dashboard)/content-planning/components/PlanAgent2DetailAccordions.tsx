'use client';

import * as React from 'react';
import AutoAwesomeOutlinedIcon from '@mui/icons-material/AutoAwesomeOutlined';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded';
import HubOutlinedIcon from '@mui/icons-material/HubOutlined';
import LabelOutlinedIcon from '@mui/icons-material/LabelOutlined';
import PostAddOutlinedIcon from '@mui/icons-material/PostAddOutlined';
import RouteOutlinedIcon from '@mui/icons-material/RouteOutlined';
import WarningAmberOutlinedIcon from '@mui/icons-material/WarningAmberOutlined';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  alpha,
  Box,
  Button,
  Chip,
  IconButton,
  MenuItem,
  Paper,
  Select,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';

import { normalizeNarrativeArcValue } from '../narrativeArcNormalize';
import type { Agent2PlanSnapshot, ContentPlanItem } from '../types';
import type { ManualContentPlanPostInput } from '@/services/contentPlanningApi';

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
    <Stack
      direction="row"
      spacing={2}
      alignItems="flex-start"
      sx={{
        py: 1.5,
        borderBottom: 1,
        borderColor: 'divider',
        '&:last-of-type': { borderBottom: 0 },
      }}
    >
      <Box
        sx={{
          width: 28,
          height: 28,
          borderRadius: 2,
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          bgcolor: (t) => alpha(t.palette.primary.main, 0.1),
          color: 'primary.main',
        }}
      >
        {icon}
      </Box>
      <Stack spacing={0.35} sx={{ minWidth: 0, flex: 1 }}>
        <Typography variant="caption" color="text.secondary" fontWeight={600} letterSpacing={0.02}>
          {label}
        </Typography>
        <Box sx={{ minWidth: 0 }}>{children}</Box>
      </Stack>
    </Stack>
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
        <Stack key={k} spacing={0.35}>
          <Typography variant="caption" color="text.secondary" fontWeight={700} letterSpacing={0.02}>
            {humanizeKey(k)}
          </Typography>
          <Typography variant="body2" color="text.primary" sx={{ lineHeight: 1.65 }}>
            {String(v)}
          </Typography>
        </Stack>
      );
    }
  }
  if (!rows.length) return null;
  return <Stack spacing={1.5}>{rows}</Stack>;
}

function renderOutlineList(value: unknown) {
  if (!Array.isArray(value) || value.length === 0) return null;
  const rows = value.filter((x) => x && typeof x === 'object') as Record<string, unknown>[];
  if (!rows.length) return null;
  return (
    <Stack spacing={1.5}>
      {rows.map((row, i) => (
        <Stack key={i} spacing={0.5}>
          <Typography variant="subtitle2" fontWeight={700} color="text.primary">
            {typeof row.section === 'string' ? row.section : `Section ${i + 1}`}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.65 }}>
            {typeof row.details === 'string' ? row.details : summarizeUnknown(row)}
          </Typography>
        </Stack>
      ))}
    </Stack>
  );
}

function renderStringList(value: unknown) {
  if (!Array.isArray(value) || value.length === 0) return null;
  if (!value.every((x) => typeof x === 'string' || typeof x === 'number')) return null;
  return (
    <Stack component="ul" spacing={0.75} sx={{ m: 0, pl: 2.25, listStyleType: 'disc' }}>
      {value.map((v, i) => (
        <Typography key={i} component="li" variant="body2" color="text.primary" sx={{ lineHeight: 1.65 }}>
          {String(v)}
        </Typography>
      ))}
    </Stack>
  );
}

function renderChipList(value: unknown) {
  if (!Array.isArray(value) || value.length === 0) return null;
  if (!value.every((x) => typeof x === 'string' || typeof x === 'number')) return null;
  return (
    <Stack direction="row" flexWrap="wrap" useFlexGap spacing={0.75}>
      {value.map((v, i) => (
        <Chip
          key={i}
          size="small"
          label={formatChipLabel(String(v))}
          variant="outlined"
          color="primary"
          sx={{ fontWeight: 500 }}
        />
      ))}
    </Stack>
  );
}

/** Renders nested objects/arrays as readable sections — never raw JSON. */
function renderStructuredValue(value: unknown, depth = 0): React.ReactNode {
  if (value === null || value === undefined || value === '') return null;
  if (depth > 8) {
    return (
      <Typography variant="body2" color="text.secondary">
        …
      </Typography>
    );
  }

  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return (
      <Typography variant="body2" color="text.primary" sx={{ whiteSpace: 'pre-wrap', lineHeight: 1.65 }}>
        {String(value)}
      </Typography>
    );
  }

  if (Array.isArray(value)) {
    if (value.length === 0) return null;
    if (value.every((x) => typeof x === 'string' || typeof x === 'number')) {
      return renderStringList(value);
    }
    const maybeOutline = value.every(
      (x) => x && typeof x === 'object' && ('section' in (x as object) || 'details' in (x as object))
    );
    if (maybeOutline) return renderOutlineList(value);

    return (
      <Stack spacing={1.25}>
        {value.map((item, i) => (
          <Box key={i} sx={{ py: 0.15 }}>
            {typeof item === 'object' && item !== null ? (
              renderStructuredObject(item as Record<string, unknown>, depth + 1)
            ) : (
              <Typography variant="body2" color="text.primary" sx={{ lineHeight: 1.65 }}>
                {String(item)}
              </Typography>
            )}
          </Box>
        ))}
      </Stack>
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
    <Stack spacing={1.25}>
      {entries.map(([k, v]) => {
        const node = renderStructuredValue(v, depth);
        if (node === null) return null;
        return (
          <Stack key={k} spacing={0.5}>
            <Typography variant="caption" color="text.secondary" fontWeight={700} letterSpacing={0.04}>
              {humanizeKey(k)}
            </Typography>
            <Box sx={{ pl: { sm: 0.5 } }}>{node}</Box>
          </Stack>
        );
      })}
    </Stack>
  );
}

const strategyPanelStickySx = {
  position: { lg: 'sticky' } as const,
  top: { lg: 16 },
  alignSelf: 'flex-start',
  maxHeight: { lg: 'calc(100vh - 120px)' },
  overflowY: { lg: 'auto' } as const,
};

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
      <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.65 }}>
        No strategy payload is stored for this plan yet. Run the planner to populate pillars, tone, and narrative arc.
      </Typography>
    );
    if (embedded) {
      return (
        <Box sx={{ ...strategyPanelStickySx, width: '100%' }}>
          <Typography variant="overline" color="text.secondary" fontWeight={700} sx={{ display: 'block', mb: 1 }}>
            Strategy
          </Typography>
          {emptyBody}
        </Box>
      );
    }
    return (
      <Paper
        elevation={0}
        sx={{
          p: 2,
          borderRadius: 2,
          border: 1,
          borderColor: 'divider',
          ...strategyPanelStickySx,
          boxShadow: '0 1px 4px rgba(15, 23, 42, 0.06)',
        }}
      >
        {emptyBody}
      </Paper>
    );
  }

  const header = (
    <Box
      sx={
        embedded
          ? {
              px: 0,
              pb: 1.5,
              borderBottom: 1,
              borderColor: 'divider',
            }
          : {
              px: 2,
              py: 1.5,
              borderBottom: 1,
              borderColor: 'divider',
              bgcolor: (t) => alpha(t.palette.primary.main, 0.08),
            }
      }
    >
      <Stack direction="row" spacing={1.25} alignItems="center">
        {/* <HubOutlinedIcon color="primary" fontSize="small" /> */}
        <Typography variant="subtitle1" fontWeight={700}>
          Strategy
        </Typography>
      </Stack>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5, pl: embedded ? 0 : 4.25 }}>
        Pillars, audience, tone, narrative arc, and planner reasoning
      </Typography>
    </Box>
  );

  const body = (
    <Box sx={embedded ? { pt: 2 } : { p: 2 }}>
      <StrategyPanel
        strategy={strategy}
        editable={editable}
        activeEditor={activeEditor}
        onStartEdit={onStartEdit}
        onCommitField={onCommitField}
      />
    </Box>
  );

  if (embedded) {
    return (
      <Box sx={{ ...strategyPanelStickySx, width: '100%', minWidth: 0 }}>
        {header}
        {body}
      </Box>
    );
  }

  return (
    <Paper
      elevation={0}
      sx={{
        borderRadius: 2,
        border: 1,
        borderColor: 'divider',
        overflow: 'hidden',
        ...strategyPanelStickySx,
        boxShadow: '0 1px 4px rgba(15, 23, 42, 0.06)',
      }}
    >
      {header}
      {body}
    </Paper>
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
  const parts = t.split(/\r?\n+/).map((s) => s.trim()).filter(Boolean);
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
      <Stack spacing={0.75}>
        <Typography variant="body2" fontWeight={700} color="text.primary" sx={{ lineHeight: 1.5 }}>
          {theme}
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.65, whiteSpace: 'pre-wrap' }}>
          {detail}
        </Typography>
      </Stack>
    );
  }
  return (
    <Typography variant="body2" color="text.primary" sx={{ lineHeight: 1.65, whiteSpace: 'pre-wrap' }}>
      {line}
    </Typography>
  );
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
      <Stack spacing={1.25}>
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
              <Paper
                key={key}
                variant="outlined"
                elevation={0}
                sx={{
                  p: 1.5,
                  borderRadius: 1,
                  borderColor: 'divider',
                  bgcolor: (t) => alpha(t.palette.primary.main, 0.04),
                }}
              >
                <Typography variant="overline" color="primary" fontWeight={700} sx={{ lineHeight: 1.2, display: 'block' }}>
                  {phaseTitle}
                </Typography>
                <Box sx={{ mt: 0.5 }}>
                  <PhaseLineBlock line={line} />
                </Box>
              </Paper>
            );
          })}
      </Stack>
    );
  }

  if (Array.isArray(value)) {
    return <>{renderStructuredValue(value)}</>;
  }

  return (
    <Typography variant="body2" color="text.primary" sx={{ lineHeight: 1.65 }}>
      {summarizeUnknown(value)}
    </Typography>
  );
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

  const renderEditableText = (
    field: string,
    value: unknown,
    multiline = true,
    minRows = 2
  ) => {
    const key = strategyEditorKey(field);
    const isOpen = editable && activeEditor === key;
    if (isOpen) {
      return (
        <TextField
          size="small"
          fullWidth
          multiline={multiline}
          minRows={multiline ? minRows : 1}
          defaultValue={String(value ?? '')}
          autoFocus
          onBlur={(e) => onCommitField?.(field, e.target.value)}
        />
      );
    }
    return (
      <Stack direction="row" spacing={0.6} alignItems="center">
        <Typography variant="body2" color="text.primary" sx={{ lineHeight: 1.65, whiteSpace: 'pre-wrap' }}>
          {String(value ?? '')}
        </Typography>
        {editable ? (
          <IconButton size="small" onClick={() => onStartEdit?.(key)}>
            <EditOutlinedIcon fontSize="inherit" />
          </IconButton>
        ) : null}
      </Stack>
    );
  };

  const renderEditableLines = (field: string, lines: string[]) => {
    const key = strategyEditorKey(field);
    const isOpen = editable && activeEditor === key;
    if (isOpen) {
      return (
        <TextField
          size="small"
          fullWidth
          multiline
          minRows={3}
          defaultValue={lines.join('\n')}
          autoFocus
          onBlur={(e) => onCommitField?.(field, parseLines(e.target.value))}
        />
      );
    }
    return (
      <Stack direction="row" spacing={0.6} alignItems="flex-start">
        <Stack direction="row" flexWrap="wrap" useFlexGap spacing={0.75} sx={{ flex: 1 }}>
          {lines.map((p, i) => (
            <Tooltip key={i} title={String(p)}>
              <Chip label={formatChipLabel(String(p))} size="small" color="primary" variant="outlined" />
            </Tooltip>
          ))}
        </Stack>
        {editable ? (
          <IconButton size="small" onClick={() => onStartEdit?.(key)}>
            <EditOutlinedIcon fontSize="inherit" />
          </IconButton>
        ) : null}
      </Stack>
    );
  };

  return (
    <Stack spacing={0}>
      {Array.isArray(pillars) && pillars.length > 0 ? (
        <PreferenceRow icon={<HubOutlinedIcon fontSize="small" />} label="Content pillars">
          {renderEditableLines('content_pillars', pillars.map((x) => String(x)))}
        </PreferenceRow>
      ) : null}
      {strategy.audience_positioning != null && String(strategy.audience_positioning).trim() ? (
        <PreferenceRow icon={<LabelOutlinedIcon fontSize="small" />} label="Audience positioning">
          {renderEditableText('audience_positioning', strategy.audience_positioning)}
        </PreferenceRow>
      ) : null}
      {strategy.tone != null && String(strategy.tone).trim() ? (
        <PreferenceRow icon={<LabelOutlinedIcon fontSize="small" />} label="Tone">
          {renderEditableText('tone', strategy.tone)}
        </PreferenceRow>
      ) : null}
      {strategy.suggested_post_count != null && String(strategy.suggested_post_count).trim() ? (
        <PreferenceRow icon={<LabelOutlinedIcon fontSize="small" />} label="Suggested post count">
          {renderEditableText('suggested_post_count', strategy.suggested_post_count, false)}
        </PreferenceRow>
      ) : null}
      {purePhases || hasNarrativeArcContent(arcRaw) ? (
        <PreferenceRow icon={<RouteOutlinedIcon fontSize="small" />} label="Narrative">
          {editable ? (
            (() => {
              const key = strategyEditorKey('narrative_arc');
              const isOpen = activeEditor === key;
              const serialized =
                typeof arcRaw === 'string'
                  ? arcRaw
                  : JSON.stringify(arcRaw ?? {}, null, 2);
              if (isOpen) {
                return (
                  <TextField
                    size="small"
                    fullWidth
                    multiline
                    minRows={4}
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
                <Stack spacing={0.6}>
                  {purePhases ? (
                    <Stack spacing={1.5}>
                      {Object.keys(purePhases)
                        .sort(phaseKeySort)
                        .filter((key) => {
                          const raw = purePhases[key];
                          return raw != null && String(raw).trim() !== '';
                        })
                        .map((key) => (
                          <Box
                            key={key}
                            sx={{
                              borderLeft: 2,
                              borderColor: (t) => alpha(t.palette.primary.main, 0.4),
                              pl: 1.5,
                              py: 0.25,
                            }}
                          >
                            <Typography
                              variant="caption"
                              color="primary"
                              fontWeight={700}
                              sx={{ display: 'block', mb: 0.5, letterSpacing: 0.02 }}
                            >
                              {formatPhaseLabel(key)}
                            </Typography>
                            <PhaseLineBlock line={String(purePhases[key])} />
                          </Box>
                        ))}
                    </Stack>
                  ) : (
                    <NarrativeArcBody value={arcRaw} />
                  )}
                  <Box>
                    <IconButton size="small" onClick={() => onStartEdit?.(key)}>
                      <EditOutlinedIcon fontSize="inherit" />
                    </IconButton>
                  </Box>
                </Stack>
              );
            })()
          ) : purePhases ? (
            <Stack spacing={1.5}>
              {Object.keys(purePhases)
                .sort(phaseKeySort)
                .filter((key) => {
                  const raw = purePhases[key];
                  return raw != null && String(raw).trim() !== '';
                })
                .map((key) => (
                  <Box
                    key={key}
                    sx={{
                      borderLeft: 2,
                      borderColor: (t) => alpha(t.palette.primary.main, 0.4),
                      pl: 1.5,
                      py: 0.25,
                    }}
                  >
                    <Typography
                      variant="caption"
                      color="primary"
                      fontWeight={700}
                      sx={{ display: 'block', mb: 0.5, letterSpacing: 0.02 }}
                    >
                      {formatPhaseLabel(key)}
                    </Typography>
                    <PhaseLineBlock line={String(purePhases[key])} />
                  </Box>
                ))}
            </Stack>
          ) : (
            <NarrativeArcBody value={arcRaw} />
          )}
        </PreferenceRow>
      ) : null}
      {strategy.reasoning != null && String(strategy.reasoning).trim() ? (
        <PreferenceRow icon={<AutoAwesomeOutlinedIcon fontSize="small" />} label="Planner reasoning">
          {renderEditableText('reasoning', strategy.reasoning)}
        </PreferenceRow>
      ) : null}
    </Stack>
  );
}

const POST_SUMMARY_KEYS = ['pillar', 'narrative_phase', 'goal', 'target_pain_point', 'angle', 'hook'] as const;

function postSectionTitle(text: string) {
  return (
    <Typography variant="subtitle2" fontWeight={700} color="text.primary" sx={{ letterSpacing: 0.01 }}>
      {text}
    </Typography>
  );
}

function sectionTitleWithEdit(
  text: string,
  editable: boolean,
  onEdit?: () => void
) {
  return (
    <Stack direction="row" spacing={0.75} alignItems="center">
      {postSectionTitle(text)}
      {editable ? (
        <IconButton size="small" onClick={onEdit}>
          <EditOutlinedIcon fontSize="inherit" />
        </IconButton>
      ) : null}
    </Stack>
  );
}

function postIndentedBlock(children: React.ReactNode) {
  if (children == null) return null;
  return (
    <Box
      sx={{
        // borderLeft: 2,
        borderColor: 'divider',
        // pl: 1.5,
        mt: 0.75,
      }}
    >
      {children}
    </Box>
  );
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
    const head = typeof headRaw === 'string' || typeof headRaw === 'number' ? headRaw : String(headRaw);
    const prev = o[head as string];
    return {
      ...o,
      [head as string]: rest.length === 0 ? nextLeaf : setDeep(prev, rest, nextLeaf),
    };
  }

  if (segments.length === 1) return { [headRaw as PropertyKey]: nextLeaf };

  const head = typeof headRaw === 'string' || typeof headRaw === 'number' ? headRaw : String(headRaw);
  const inner = setDeep(undefined, rest, nextLeaf);
  return { [head as PropertyKey]: inner };
}

function immutableSetNested(
  container: Record<string, unknown>,
  topKey: 'format_spec' | 'design_spec',
  segments: PropertyKey[],
  leaf: unknown
): Record<string, unknown> {
  const currentRoot = container[topKey];
  const base = cloneJson(currentRoot ?? {});
  const merged = setDeep(base, segments, leaf) as Record<string, unknown>;
  return { ...container, [topKey]: merged };
}

/** Active editor key for one combined textarea under format_spec/design_spec. */
function subtreeEditorKey(postIndex: number, topField: 'format_spec' | 'design_spec', path: PropertyKey[]): string {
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
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return true;
  if (Array.isArray(value)) return isOnlyStringNumberArray(value);

  if (isPlainObject(value)) {
    const vals = Object.values(value).filter((v) => v !== undefined && v !== null && v !== '');
    if (!vals.length) return false;
    // Nested records → walk via `EditableSubtreeBlocks`, do not stringify into one textarea.
    if (vals.some((v) => isPlainObject(v))) return false;
    // Design-style objects: only strings/numbers/booleans → one editor per field.
    if (vals.every((v) => typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean')) {
      return false;
    }
    const hasScalar = vals.some(
      (v) => typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean'
    );
    const hasArray = vals.some((v) => Array.isArray(v));
    if (hasScalar && hasArray) return false;
    return vals.every(
      (v) =>
        typeof v === 'string' ||
        typeof v === 'number' ||
        typeof v === 'boolean' ||
        (Array.isArray(v) && isOnlyStringNumberArray(v))
    );
  }
  return false;
}

function subtreeToCombinedText(value: unknown): string {
  if (value === null || value === undefined || value === '') return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.map((x) => String(x).trim()).filter(Boolean).join('\n');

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
  return line.replace(/^\s*[-•*]\s*/, '').replace(/^\s*\d+[.)]\s*/, '').trim();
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
    const orderedKeys = Object.keys(o).filter((k) => o[k] !== undefined && o[k] !== null && o[k] !== '');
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
        const slice = orderedKeys.length === 1 ? lines.slice(i) : lines.slice(i, Math.min(lines.length, i + count));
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
      <Stack spacing={0.5} sx={{ pl: depth * 1 }}>
        {!isOpen ? (
          suppressCombinedEditButton ? (
            <Box sx={{ minWidth: 0, '& *': { whiteSpace: 'pre-wrap' as const } }}>{renderStructuredValue(value)}</Box>
          ) : (
            <Stack direction="row" spacing={0.75} alignItems="flex-start">
              <Box sx={{ flex: 1, minWidth: 0, '& *': { whiteSpace: 'pre-wrap' as const } }}>
                {renderStructuredValue(value)}
              </Box>
              <IconButton size="small" onClick={() => onStartEdit(key)} sx={{ mt: -0.25 }}>
                <EditOutlinedIcon fontSize="inherit" />
              </IconButton>
            </Stack>
          )
        ) : (
          <TextField
            size="small"
            fullWidth
            multiline
            minRows={4}
            defaultValue={blob}
            autoFocus
            placeholder="Edit all lines in this subsection"
            onBlur={(e) => onCommitNested(path, combinedTextToSubtree(value, e.target.value))}
          />
        )}
      </Stack>
    );
  }

  if (Array.isArray(value)) {
    if (!editable) {
      return <Box sx={{ pl: depth }}>{renderStructuredValue(value)}</Box>;
    }
    return (
      <Stack spacing={1.25} sx={{ pl: depth }}>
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
      </Stack>
    );
  }

  if (typeof value === 'object') {
    const o = value as Record<string, unknown>;
    const entries = Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '');
    if (!entries.length) return null;

    return (
      <Stack spacing={1.5} sx={{ pl: depth ? 1 : 0 }}>
        {entries.map(([k, v]) => {
          const childPath = [...path, k];
          const editBesideTitle = editable && isCombinedEditableSubtree(v);
          const childKey = subtreeEditorKey(postIndex, topField, childPath);
          const titleRowOpen = activeEditor === childKey;

          return (
            <Stack key={k} spacing={0.5}>
              <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap>
                <Typography variant="caption" color="text.secondary" fontWeight={700} letterSpacing={0.04} component="span">
                  {humanizeKey(k)}
                </Typography>
                {editBesideTitle && !titleRowOpen ? (
                  <IconButton size="small" onClick={() => onStartEdit(childKey)} aria-label={`Edit ${humanizeKey(k)}`}>
                    <EditOutlinedIcon fontSize="inherit" />
                  </IconButton>
                ) : null}
              </Stack>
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
            </Stack>
          );
        })}
      </Stack>
    );
  }

  return <Box sx={{ pl: depth }}>{renderStructuredValue(value)}</Box>;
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
    leaf: unknown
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
    <Stack spacing={2.25}>
      {linkedInType ? (
        <Stack
          direction="row"
          spacing={0.75}
          alignItems="center"
          justifyContent="flex-start"
          flexWrap="wrap"
          sx={{ mt: 0.5 }}
        >
          {sectionTitleWithEdit('LinkedIn post format', editable, () => onStartEdit?.(`${postIndex}:type`, linkedInType))}
          {editable && currentEditor('type') ? (
            <Select
              size="small"
              value={String(post.type ?? 'text').toLowerCase()}
              onChange={(e) => onCommitField?.('type', e.target.value)}
              onBlur={() => onCommitField?.('type', String(post.type ?? 'text').toLowerCase())}
            >
              <MenuItem value="text">Text</MenuItem>
              <MenuItem value="carousel">Carousel</MenuItem>
              <MenuItem value="question">Question</MenuItem>
            </Select>
          ) : (
            <Typography variant="body2" fontWeight={700} color="primary" sx={{ lineHeight: 1.35 }}>
              {formatChipLabel(linkedInType)} Post
            </Typography>
          )}
        </Stack>
      ) : null}

      {summary ? (
        <Stack spacing={1}>
          {postSectionTitle('Plan overview')}
          <Stack spacing={1}>
            {POST_SUMMARY_KEYS.map((key) => {
              const raw = post[key];
              if (raw == null || String(raw).trim() === '') return null;
              const field = String(key);
              return (
                <Stack key={field} spacing={0.35}>
                  <Stack direction="row" spacing={0.6} alignItems="center">
                    <Typography variant="caption" color="text.secondary" fontWeight={700} letterSpacing={0.02}>
                      {humanizeKey(field)}
                    </Typography>
                    {editable ? (
                      <IconButton size="small" onClick={() => onStartEdit?.(`${postIndex}:${field}`, String(raw))}>
                        <EditOutlinedIcon fontSize="inherit" />
                      </IconButton>
                    ) : null}
                  </Stack>
                  {editable && currentEditor(field) ? (
                    <TextField
                      size="small"
                      fullWidth
                      multiline
                      minRows={field === 'angle' ? 2 : 1}
                      defaultValue={String(raw)}
                      autoFocus
                      onBlur={(e) => onCommitField?.(field, e.target.value)}
                    />
                  ) : (
                    <Typography variant="body2" color="text.primary" sx={{ lineHeight: 1.65 }}>
                      {String(raw)}
                    </Typography>
                  )}
                </Stack>
              );
            })}
          </Stack>
        </Stack>
      ) : null}

      {Array.isArray(hookVars) && hookVars.length > 0 ? (
        <Stack spacing={1}>
          {sectionTitleWithEdit('Hook variations', editable, () =>
            onStartEdit?.(`${postIndex}:hook_variations`, asPrettyText(hookVars))
          )}
          {editable && currentEditor('hook_variations') ? (
            <TextField
              size="small"
              fullWidth
              multiline
              minRows={3}
              defaultValue={asPrettyText(hookVars)}
              autoFocus
              onBlur={(e) => onCommitField?.('hook_variations', parseLines(e.target.value))}
            />
          ) : (
            postIndentedBlock(renderStringList(hookVars) ?? renderChipList(hookVars))
          )}
        </Stack>
      ) : null}

      {outline != null && Array.isArray(outline) && outline.length > 0 ? (
        <Stack spacing={1}>
          {sectionTitleWithEdit('Content outline', editable, () =>
            onStartEdit?.(`${postIndex}:content_outline`, asPrettyText(outline))
          )}
          {editable && currentEditor('content_outline') ? (
            <TextField
              size="small"
              fullWidth
              multiline
              minRows={4}
              defaultValue={asPrettyText(outline)}
              autoFocus
              onBlur={(e) => onCommitField?.('content_outline', parseMaybeJson(e.target.value))}
            />
          ) : (
            postIndentedBlock(renderOutlineList(outline))
          )}
        </Stack>
      ) : null}

      {Array.isArray(keyPoints) && keyPoints.length > 0 ? (
        <Stack spacing={1}>
          {sectionTitleWithEdit('Key points', editable, () =>
            onStartEdit?.(`${postIndex}:key_points`, asPrettyText(keyPoints))
          )}
          {editable && currentEditor('key_points') ? (
            <TextField
              size="small"
              fullWidth
              multiline
              minRows={3}
              defaultValue={asPrettyText(keyPoints)}
              autoFocus
              onBlur={(e) => onCommitField?.('key_points', parseLines(e.target.value))}
            />
          ) : (
            postIndentedBlock(renderChipList(keyPoints) ?? renderStringList(keyPoints))
          )}
        </Stack>
      ) : null}

      {supporting != null &&
      (Array.isArray(supporting)
        ? supporting.length > 0
        : typeof supporting === 'object'
          ? Object.keys(supporting as object).length > 0
          : String(supporting).trim().length > 0) ? (
        <Stack spacing={1}>
          {sectionTitleWithEdit('Supporting ideas', editable, () =>
            onStartEdit?.(`${postIndex}:supporting_ideas`, asPrettyText(supporting))
          )}
          {editable && currentEditor('supporting_ideas') ? (
            <TextField
              size="small"
              fullWidth
              multiline
              minRows={3}
              defaultValue={asPrettyText(supporting)}
              autoFocus
              onBlur={(e) => onCommitField?.('supporting_ideas', parseMaybeJson(e.target.value))}
            />
          ) : (
            postIndentedBlock(renderStringList(supporting) ?? renderStructuredValue(supporting))
          )}
        </Stack>
      ) : null}

      {formatSpec != null && typeof formatSpec === 'object' ? (
        <Stack spacing={1}>
          {postSectionTitle('Format-specific plan')}
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: -0.25 }}>
            Slides, beats, layout, and other details for this format.
          </Typography>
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
                onCommitNested={(segments, leaf) =>
                  onCommitNested('format_spec', segments, leaf)
                }
              />
            ) : (
              renderStructuredValue(formatSpec)
            )
          )}
        </Stack>
      ) : null}

      {designSpec != null && typeof designSpec === 'object' ? (
        <Stack spacing={1}>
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
                onCommitNested={(segments, leaf) =>
                  onCommitNested('design_spec', segments, leaf)
                }
              />
            ) : (
              renderStructuredValue(designSpec)
            )
          )}
        </Stack>
      ) : null}

      {cta != null && String(cta).trim() ? (
        <Stack spacing={0.75}>
          {sectionTitleWithEdit('Call to action', editable, () => onStartEdit?.(`${postIndex}:cta`, String(cta)))}
          {editable && currentEditor('cta') ? (
            <TextField
              size="small"
              fullWidth
              multiline
              minRows={2}
              defaultValue={String(cta)}
              autoFocus
              onBlur={(e) => onCommitField?.('cta', e.target.value)}
            />
          ) : (
            <Typography variant="body2" color="text.primary" sx={{ lineHeight: 1.65 }}>
              {String(cta)}
            </Typography>
          )}
        </Stack>
      ) : null}

      {why != null && String(why).trim() ? (
        <Stack spacing={0.75}>
          {sectionTitleWithEdit('Why this format', editable, () =>
            onStartEdit?.(`${postIndex}:why_this_format`, String(why))
          )}
          {editable && currentEditor('why_this_format') ? (
            <TextField
              size="small"
              fullWidth
              multiline
              minRows={2}
              defaultValue={String(why)}
              autoFocus
              onBlur={(e) => onCommitField?.('why_this_format', e.target.value)}
            />
          ) : (
            <Typography variant="body2" color="text.primary" sx={{ lineHeight: 1.65 }}>
              {String(why)}
            </Typography>
          )}
        </Stack>
      ) : null}

      {knowledge != null &&
      (Array.isArray(knowledge)
        ? knowledge.length > 0
        : typeof knowledge === 'string'
          ? knowledge.trim().length > 0
          : typeof knowledge === 'object' && Object.keys(knowledge as object).length > 0) ? (
        <Stack spacing={1}>
          {sectionTitleWithEdit('Knowledge used', editable, () =>
            onStartEdit?.(`${postIndex}:knowledge_used`, asPrettyText(knowledge))
          )}
          {editable && currentEditor('knowledge_used') ? (
            <TextField
              size="small"
              fullWidth
              multiline
              minRows={4}
              defaultValue={asPrettyText(knowledge)}
              autoFocus
              onBlur={(e) => onCommitField?.('knowledge_used', parseMaybeJson(e.target.value))}
            />
          ) : (
            postIndentedBlock(
              renderStringList(knowledge) ?? renderChipList(knowledge) ?? renderStructuredValue(knowledge)
            )
          )}
        </Stack>
      ) : null}
    </Stack>
  );
}

export function extractPostsArray(agent2: Agent2PlanSnapshot | undefined): Record<string, unknown>[] {
  if (!agent2?.posts || typeof agent2.posts !== 'object') return [];
  const root = agent2.posts as Record<string, unknown>;
  const inner = root.posts;
  if (Array.isArray(inner)) return inner.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object');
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

const accordionShellSx = {
  border: 1,
  borderColor: 'divider',
  borderRadius: 1,
  boxShadow: '0 1px 3px rgba(15, 23, 42, 0.06)',
  '&:before': { display: 'none' },
  overflow: 'hidden',
  bgcolor: 'background.paper',
};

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
      <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.65 }}>
        Post-level outlines and format details will appear here after a successful run. Strategy and reasoning are in the
        column on the right.
      </Typography>
    );
  }

  return (
    <Stack spacing={2}>
      {posts.map((post, index) => {
        const title = typeof post.title === 'string' && post.title.trim() ? post.title.trim() : `Post ${index + 1}`;
        const typ = typeof post.type === 'string' ? post.type : 'Post';
        const goal = typeof post.goal === 'string' ? post.goal : '';
        const angle = typeof post.angle === 'string' ? post.angle : '';
        const wf = workflowItems?.[index];

        const editable = manualEditMode && onChangePost;
        return (
          <Accordion key={`${title}-${index}`} disableGutters elevation={0} sx={accordionShellSx}>
            <AccordionSummary
              expandIcon={<ExpandMoreRoundedIcon sx={{ color: 'text.secondary' }} />}
              sx={{
                px: 2,
                py: 1.75,
                minHeight: 72,
                '& .MuiAccordionSummary-content': { my: 1, alignItems: 'flex-start', gap: 2 },
              }}
            >
              <PostAddOutlinedIcon color="primary" sx={{ mt: 0.25 }} />
              <Box sx={{ minWidth: 0, flex: 1 }}>
                <Typography variant="subtitle1" fontWeight={700} sx={{ mb: angle ? 0.5 : 0, pr: 0.5 }}>
                  {title}
                </Typography>
                {angle ? (
                  <Typography
                    variant="body2"
                    color="text.secondary"
                    sx={{
                      mb: 1.25,
                      lineHeight: 1.55,
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                    }}
                  >
                    {angle}
                  </Typography>
                ) : null}
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap alignItems="center">
                  <Chip
                    size="small"
                    label={formatChipLabel(typ)}
                    color="primary"
                    variant="outlined"
                    sx={{ fontWeight: 600 }}
                  />
                  {goal ? (
                    <Chip
                      size="small"
                      label={formatChipLabel(goal)}
                      variant="outlined"
                      sx={{ fontWeight: 500, color: 'text.secondary' }}
                    />
                  ) : null}
                  {wf ? (
                    <Chip size="small" label={formatChipLabel(wf.status)} variant="outlined" sx={{ fontWeight: 600 }} />
                  ) : null}
                  {editable ? (
                    <IconButton
                      size="small"
                      color="error"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeletePost?.(index);
                      }}
                    >
                      <DeleteOutlineRoundedIcon fontSize="small" />
                    </IconButton>
                  ) : null}
                </Stack>
              </Box>
            </AccordionSummary>
            <AccordionDetails sx={{ px: 2, pb: 2.5, pt: 0, borderTop: 1, borderColor: 'divider' }}>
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
                  const merged = immutableSetNested(base, rootField, segments, leaf) as Record<string, unknown>;
                  onChangePost?.(index, { ...(merged as EditablePost) });
                  setActiveEditor(null);
                }}
              />
            </AccordionDetails>
          </Accordion>
        );
      })}

      {manualEditMode ? (
        <Button variant="outlined" onClick={onAddPost} sx={{ alignSelf: 'flex-start' }}>
          Add new post
        </Button>
      ) : null}
      {manualEditMode && hasUnsavedChanges ? (
        <Typography variant="body2" color="warning.main" fontWeight={600}>
          (edited not saved)
        </Typography>
      ) : null}

      {agent2?.routerTrace && agent2.routerTrace.length > 0 ? (
        <Accordion disableGutters elevation={0} sx={accordionShellSx}>
          <AccordionSummary expandIcon={<ExpandMoreRoundedIcon sx={{ color: 'text.secondary' }} />} sx={{ px: 2, py: 1.5 }}>
            <RouteOutlinedIcon color="action" sx={{ mr: 1 }} />
            <Typography variant="subtitle2" fontWeight={700}>
              Pipeline routing
            </Typography>
          </AccordionSummary>
          <AccordionDetails sx={{ px: 2, pb: 2 }}>
            <Stack spacing={1.25}>
              {agent2.routerTrace.map((line, i) => (
                <Typography key={i} variant="body2" color="text.secondary" sx={{ lineHeight: 1.6 }}>
                  {typeof line === 'string' ? line : summarizeUnknown(line)}
                </Typography>
              ))}
            </Stack>
          </AccordionDetails>
        </Accordion>
      ) : null}

      {agent2?.errors && agent2.errors.length > 0 ? (
        <Accordion defaultExpanded disableGutters elevation={0} sx={{ ...accordionShellSx, borderColor: (t) => alpha(t.palette.warning.main, 0.45) }}>
          <AccordionSummary expandIcon={<ExpandMoreRoundedIcon sx={{ color: 'text.secondary' }} />} sx={{ px: 2, py: 1.5 }}>
            <WarningAmberOutlinedIcon color="warning" sx={{ mr: 1 }} />
            <Typography variant="subtitle2" fontWeight={700} color="warning.dark">
              Notes & warnings
            </Typography>
          </AccordionSummary>
          <AccordionDetails sx={{ px: 2, pb: 2 }}>
            <Stack spacing={1.25}>
              {agent2.errors.map((e, i) => (
                <Typography key={i} variant="body2" color="text.secondary" sx={{ lineHeight: 1.6 }}>
                  {typeof e === 'string' ? e : summarizeUnknown(e)}
                </Typography>
              ))}
            </Stack>
          </AccordionDetails>
        </Accordion>
      ) : null}
    </Stack>
  );
}
