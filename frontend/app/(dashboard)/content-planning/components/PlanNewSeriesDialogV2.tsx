'use client';

import * as React from 'react';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import AutoAwesomeRoundedIcon from '@mui/icons-material/AutoAwesomeRounded';
import AddCircleOutlineRoundedIcon from '@mui/icons-material/AddCircleOutlineRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import PictureAsPdfRoundedIcon from '@mui/icons-material/PictureAsPdfRounded';
import ArticleRoundedIcon from '@mui/icons-material/ArticleRounded';
import InsertDriveFileRoundedIcon from '@mui/icons-material/InsertDriveFileRounded';
import YouTubeIcon from '@mui/icons-material/YouTube';
import LinkRoundedIcon from '@mui/icons-material/LinkRounded';
import LinkedInIcon from '@mui/icons-material/LinkedIn';
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Card,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  Stack,
  Step,
  StepLabel,
  Stepper,
  TextField,
  Typography,
} from '@mui/material';
import { useAppSelector } from '@/store/hooks';

import { createContentPlan, uploadWorkspaceAssetFile } from '@/services/contentPlanningApi';
import {
  consumeContentPlanningAgent2Stream,
  type ContentPlanningAgent2StreamEvent,
} from '@/services/contentPlanningAgent2Stream';

import { buildContentPlanFromRunFinal } from '../buildContentPlanFromRunFinal';
import { applyPlanningTimelineEvent, type TimelineRow } from '../planAgent2Timeline';
import type { ContentPlan, CreateContentPlanPayload, KnowledgeBaseInput } from '../types';
import { PlanAgent2StreamPanel, type Agent2PanelPhase } from './PlanAgent2StreamPanel';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Called after Agent2 finishes and the plan is mapped for the UI. */
  onComplete: (plan: ContentPlan) => void;
}

interface NoteItem {
  id: string;
  text: string;
}
interface LinkItem {
  id: string;
  url: string;
}
const id = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const STEPS = ['Basics & Audience', 'Knowledge Base'];
const GOAL_OPTIONS = ['Build Authority', 'Increase Reach', 'Generate Leads', 'Educate Audience'];
const POST_COUNT_OPTIONS = [3, 5, 7, 10];
const AUDIENCE_PRESETS = ['Founders', 'Developers', 'Job Seekers', 'Marketing Leads'];

const fileIcon = (file: File) => {
  const ext = file.name.split('.').pop()?.toLowerCase();
  if (ext === 'pdf') return <PictureAsPdfRoundedIcon color="error" />;
  if (ext === 'doc' || ext === 'docx' || ext === 'txt') return <ArticleRoundedIcon color="primary" />;
  return <InsertDriveFileRoundedIcon color="action" />;
};

const linkIcon = (url: string) => {
  const v = url.toLowerCase();
  if (v.includes('youtube.com') || v.includes('youtu.be')) return <YouTubeIcon color="error" />;
  if (v.includes('linkedin.com')) return <LinkedInIcon color="primary" />;
  return <LinkRoundedIcon color="action" />;
};

export function PlanNewSeriesDialogV2({ open, onClose, onComplete }: Props) {
  const authUser = useAppSelector((s) => s.auth.user) as
    | { activeWorkspaceId?: string | null }
    | null
    | undefined;
  const workspaceId = authUser?.activeWorkspaceId ?? null;

  const [step, setStep] = React.useState(0);
  const [generating, setGenerating] = React.useState(false);
  const [panelPhase, setPanelPhase] = React.useState<Agent2PanelPhase>('running');
  const [timeline, setTimeline] = React.useState<TimelineRow[]>([]);
  const [streamError, setStreamError] = React.useState<string | null>(null);
  const [preflightError, setPreflightError] = React.useState<string | null>(null);

  const [topic, setTopic] = React.useState('');
  const [goal, setGoal] = React.useState(GOAL_OPTIONS[0] ?? '');
  const [postCount, setPostCount] = React.useState(5);
  const [audiences, setAudiences] = React.useState<string[]>([]);
  const [audienceNotes, setAudienceNotes] = React.useState('');
  const [notes, setNotes] = React.useState<NoteItem[]>([{ id: id(), text: '' }]);
  const [links, setLinks] = React.useState<LinkItem[]>([{ id: id(), url: '' }]);
  const [files, setFiles] = React.useState<File[]>([]);

  const abortRef = React.useRef<AbortController | null>(null);
  const completionTimerRef = React.useRef<number | null>(null);
  const agent2RunIdRef = React.useRef<string | null>(null);

  const resetForm = React.useCallback(() => {
    setStep(0);
    setGenerating(false);
    setPanelPhase('running');
    setTimeline([]);
    setStreamError(null);
    setPreflightError(null);
    setTopic('');
    setGoal(GOAL_OPTIONS[0] ?? '');
    setPostCount(5);
    setAudiences([]);
    setAudienceNotes('');
    setNotes([{ id: id(), text: '' }]);
    setLinks([{ id: id(), url: '' }]);
    setFiles([]);
    abortRef.current?.abort();
    abortRef.current = null;
    if (completionTimerRef.current) {
      window.clearTimeout(completionTimerRef.current);
      completionTimerRef.current = null;
    }
    agent2RunIdRef.current = null;
  }, []);

  React.useEffect(() => {
    if (!open) {
      resetForm();
    }
  }, [open, resetForm]);

  const canProceed = Boolean(topic.trim() && goal.trim() && postCount > 0);
  const knowledgeBase: KnowledgeBaseInput | undefined = React.useMemo(() => {
    const ns = notes.map((n) => n.text.trim()).filter(Boolean);
    const ls = links.map((l) => l.url.trim()).filter(Boolean);
    if (!ns.length && !ls.length && !files.length) return undefined;
    return { notes: ns, links: ls, files };
  }, [notes, links, files]);

  const payload: CreateContentPlanPayload = {
    topic: topic.trim(),
    goal: goal.trim(),
    postCount,
    audiences: audiences.length ? audiences : undefined,
    audienceNotes: audienceNotes.trim() || undefined,
    knowledgeBase,
  };

  const applyEvent = React.useCallback((ev: ContentPlanningAgent2StreamEvent) => {
    setTimeline((prev) => applyPlanningTimelineEvent(prev, ev));
  }, []);

  const runGeneration = React.useCallback(async () => {
    if (!workspaceId) {
      setPreflightError('No active workspace. Select a workspace and try again.');
      return;
    }
    setPreflightError(null);
    setGenerating(true);
    setPanelPhase('running');
    setTimeline([]);
    setStreamError(null);
    agent2RunIdRef.current = null;

    const ac = new AbortController();
    abortRef.current = ac;

    try {
      const assetIds: string[] = [];
      for (const f of files) {
        const aid = await uploadWorkspaceAssetFile(workspaceId, f);
        assetIds.push(aid);
      }

      const planRow = await createContentPlan(workspaceId, {
        topic: payload.topic,
        goal: payload.goal,
        postCount: payload.postCount,
        audiences: payload.audiences,
        audienceNotes: payload.audienceNotes,
      });
      const notesArr = notes.map((n) => n.text.trim()).filter(Boolean);
      const linksArr = links.map((l) => l.url.trim()).filter(Boolean);

      const intake: Record<string, unknown> = {
        topic: payload.topic,
        goal: payload.goal,
        postCount: payload.postCount,
        audiences: payload.audiences,
        audienceNotes: payload.audienceNotes,
        knowledgeBase: {
          ...(notesArr.length ? { notes: notesArr } : {}),
          ...(linksArr.length ? { links: linksArr } : {}),
          ...(assetIds.length ? { assetIds } : {}),
        },
      };

      let finalPayload: Record<string, unknown> | null = null;
      let terminalError: string | null = null;

      await consumeContentPlanningAgent2Stream(
        workspaceId,
        planRow.id,
        { intake, agent2: { includeKnowledgeIngestion: true } },
        (ev) => {
          if (typeof ev.runId === 'string' && ev.runId.trim()) {
            agent2RunIdRef.current = ev.runId.trim();
          }
          applyEvent(ev);
          if (ev.type === 'done' && ev.final && typeof ev.final === 'object') {
            finalPayload = ev.final as Record<string, unknown>;
          }
          if (ev.type === 'error') {
            terminalError =
              typeof ev.message === 'string' && ev.message.trim() ? ev.message.trim() : 'Run failed';
            setStreamError(terminalError);
            setPanelPhase('error');
          }
        },
        {
          signal: ac.signal,
          idempotencyKey: `plan-${planRow.id}-${Date.now()}`,
        }
      );

      if (ac.signal.aborted) {
        return;
      }

      if (terminalError) {
        return;
      }

      if (finalPayload) {
        setPanelPhase('success');
        const plan = buildContentPlanFromRunFinal(planRow.id, payload, finalPayload, {
          runId: agent2RunIdRef.current ?? undefined,
        });
        completionTimerRef.current = window.setTimeout(() => {
          onComplete(plan);
        }, 520) as unknown as number;
        return;
      }

      setStreamError('Stream ended before completion. Please try again.');
      setPanelPhase('error');
    } catch (e: unknown) {
      if (ac.signal.aborted) return;
      const msg = e instanceof Error ? e.message : 'Generation failed';
      setStreamError(msg);
      setPanelPhase('error');
    }
  }, [workspaceId, payload, notes, links, files, applyEvent, onComplete]);

  React.useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (completionTimerRef.current) window.clearTimeout(completionTimerRef.current);
    };
  }, []);

  const handleClose = () => {
    abortRef.current?.abort();
    onClose();
  };

  const handleGenerateClick = () => {
    void runGeneration();
  };

  return (
    <Dialog
      open={open}
      onClose={(_, reason) => {
        if (reason === 'backdropClick' && generating) return;
        handleClose();
      }}
      fullWidth
      maxWidth={false}
      PaperProps={{ sx: { width: '70vw', minHeight: '50vh', maxHeight: '85vh' } }}
    >
      <DialogTitle sx={{ pr: 6 }}>
        Plan New Series
        <IconButton
          aria-label={generating ? 'Cancel and close' : 'Close dialog'}
          onClick={handleClose}
          sx={{ position: 'absolute', right: 12, top: 12 }}
        >
          <CloseRoundedIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers sx={{ overflowY: 'auto' }}>
        {preflightError ? (
          <Alert severity="warning" sx={{ mb: 2 }}>
            {preflightError}
          </Alert>
        ) : null}

        {!generating && (
          <Stepper activeStep={step} sx={{ mb: 3 }}>
            {STEPS.map((s) => (
              <Step key={s}>
                <StepLabel>{s}</StepLabel>
              </Step>
            ))}
          </Stepper>
        )}

        {generating ? (
          <PlanAgent2StreamPanel
            phase={panelPhase}
            rows={timeline}
            errorText={streamError}
            topicHint={topic.trim()}
          />
        ) : (
          <>
            {step === 0 && (
              <Stack spacing={2}>
                <TextField label="Topic" value={topic} onChange={(e) => setTopic(e.target.value)} fullWidth required />
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                  <Autocomplete
                    freeSolo
                    options={GOAL_OPTIONS}
                    value={goal}
                    onChange={(_, v) => setGoal(v ?? '')}
                    onInputChange={(_, v) => setGoal(v)}
                    sx={{ flex: 1 }}
                    renderInput={(p) => <TextField {...p} label="Goal (select or type your own)" />}
                  />
                  <TextField
                    sx={{ flex: 1 }}
                    label="Number Of Posts"
                    value={postCount}
                    onChange={(e) => setPostCount(Number(e.target.value))}
                    select
                    SelectProps={{ native: true }}
                  >
                    {POST_COUNT_OPTIONS.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </TextField>
                </Stack>
                <Autocomplete
                  multiple
                  freeSolo
                  options={AUDIENCE_PRESETS}
                  value={audiences}
                  onChange={(_, v) =>
                    setAudiences(Array.from(new Set(v.map((x) => x.trim()).filter(Boolean))))
                  }
                  renderTags={(v, props) =>
                    v.map((o, i) => <Chip {...props({ index: i })} key={o} label={o} size="small" color="primary" />)
                  }
                  renderInput={(p) => <TextField {...p} label="Audience (chips or manual)" />}
                />
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                  {AUDIENCE_PRESETS.filter((p) => !audiences.includes(p)).map((p) => (
                    <Chip
                      key={p}
                      label={p}
                      clickable
                      variant="outlined"
                      onClick={() => setAudiences((prev) => [...prev, p])}
                    />
                  ))}
                </Stack>
                <TextField
                  label="Notes Or More Details"
                  value={audienceNotes}
                  onChange={(e) => setAudienceNotes(e.target.value)}
                  multiline
                  minRows={4}
                  fullWidth
                />
              </Stack>
            )}
            {step === 1 && (
              <Stack spacing={2.5}>
                <Stack spacing={1.25}>
                  <Stack direction="row" justifyContent="space-between">
                    <Typography variant="subtitle1" fontWeight={600}>
                      Notes
                    </Typography>
                    <Button
                      variant="outlined"
                      startIcon={<AddCircleOutlineRoundedIcon />}
                      onClick={() => setNotes((prev) => [...prev, { id: id(), text: '' }])}
                    >
                      Add Note
                    </Button>
                  </Stack>
                  {notes.map((n, i) => (
                    <Card key={n.id} variant="outlined" sx={{ p: 1.5 }}>
                      <Stack spacing={1}>
                        <Stack direction="row" justifyContent="space-between" alignItems="center">
                          <Typography variant="caption">Note {i + 1}</Typography>
                          <IconButton
                            size="small"
                            onClick={() =>
                              setNotes((prev) => (prev.length === 1 ? prev : prev.filter((x) => x.id !== n.id)))
                            }
                          >
                            <DeleteOutlineRoundedIcon fontSize="small" />
                          </IconButton>
                        </Stack>
                        <TextField
                          label="Knowledge note"
                          value={n.text}
                          onChange={(e) =>
                            setNotes((prev) => prev.map((x) => (x.id === n.id ? { ...x, text: e.target.value } : x)))
                          }
                          multiline
                          minRows={4}
                          fullWidth
                        />
                      </Stack>
                    </Card>
                  ))}
                </Stack>
                <Stack spacing={1.25}>
                  <Stack direction="row" justifyContent="space-between">
                    <Typography variant="subtitle1" fontWeight={600}>
                      Upload Files
                    </Typography>
                    <Button variant="outlined" component="label" startIcon={<AddCircleOutlineRoundedIcon />}>
                      Add Files
                      <input
                        hidden
                        type="file"
                        multiple
                        accept=".pdf,.doc,.docx,.txt"
                        onChange={(e) => {
                          const incoming = Array.from(e.target.files ?? []);
                          if (incoming.length) setFiles((prev) => [...prev, ...incoming]);
                          e.currentTarget.value = '';
                        }}
                      />
                    </Button>
                  </Stack>
                  {files.map((f, idx) => (
                    <Card key={`${f.name}-${f.lastModified}-${idx}`} variant="outlined" sx={{ p: 1.5 }}>
                      <Stack direction="row" spacing={1.25} alignItems="center">
                        {fileIcon(f)}
                        <Box sx={{ minWidth: 0, flex: 1 }}>
                          <Typography variant="body2" fontWeight={600} noWrap>
                            {f.name}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {Math.ceil(f.size / 1024)} KB
                          </Typography>
                        </Box>
                        <IconButton size="small" onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}>
                          <DeleteOutlineRoundedIcon fontSize="small" />
                        </IconButton>
                      </Stack>
                    </Card>
                  ))}
                </Stack>
                <Divider />
                <Stack spacing={1.25}>
                  <Stack direction="row" justifyContent="space-between">
                    <Typography variant="subtitle1" fontWeight={600}>
                      Links
                    </Typography>
                    <Button
                      variant="outlined"
                      startIcon={<AddCircleOutlineRoundedIcon />}
                      onClick={() => setLinks((prev) => [...prev, { id: id(), url: '' }])}
                    >
                      Add Link
                    </Button>
                  </Stack>
                  {links.map((l, i) => (
                    <Card key={l.id} variant="outlined" sx={{ p: 1.5 }}>
                      <Stack direction="row" spacing={1.25} alignItems="flex-start">
                        <Box sx={{ pt: 1 }}>{linkIcon(l.url)}</Box>
                        <TextField
                          label={`Link ${i + 1}`}
                          value={l.url}
                          onChange={(e) =>
                            setLinks((prev) => prev.map((x) => (x.id === l.id ? { ...x, url: e.target.value } : x)))
                          }
                          fullWidth
                        />
                        <IconButton
                          size="small"
                          onClick={() =>
                            setLinks((prev) => (prev.length === 1 ? prev : prev.filter((x) => x.id !== l.id)))
                          }
                          sx={{ mt: 0.5 }}
                        >
                          <DeleteOutlineRoundedIcon fontSize="small" />
                        </IconButton>
                      </Stack>
                    </Card>
                  ))}
                </Stack>
              </Stack>
            )}
          </>
        )}
      </DialogContent>
      {!generating && (
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={handleClose}>Cancel</Button>
          {step > 0 && <Button onClick={() => setStep((s) => Math.max(s - 1, 0))} variant="outlined">Back</Button>}
          {step < STEPS.length - 1 ? (
            <Button
              onClick={() => setStep((s) => Math.min(s + 1, STEPS.length - 1))}
              variant="contained"
              disabled={step === 0 && !canProceed}
            >
              Next
            </Button>
          ) : (
            <Button
              onClick={handleGenerateClick}
              variant="contained"
              startIcon={<AutoAwesomeRoundedIcon />}
              disabled={!canProceed || !workspaceId}
            >
              Generate Plan
            </Button>
          )}
        </DialogActions>
      )}
    </Dialog>
  );
}
