'use client';

import * as React from 'react';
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
import {
  CirclePlusIcon,
  FileIcon,
  FileTextIcon,
  LinkIcon,
  NewspaperIcon,
  SparklesIcon,
  Trash2Icon,
  TriangleAlertIcon,
} from 'lucide-react';
import { LinkedInIcon, YouTubeIcon } from '@/components/icons/brand-icons';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { OptionSelect } from '@/components/ui/option-select';
import { Separator } from '@/components/ui/separator';
import { Stepper } from '@/components/ui/stepper';
import { SuggestInput } from '@/components/ui/suggest-input';
import { TagInput } from '@/components/ui/tag-input';
import { Textarea } from '@/components/ui/textarea';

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
  if (ext === 'pdf') return <FileTextIcon className="size-5 text-destructive" />;
  if (ext === 'doc' || ext === 'docx' || ext === 'txt')
    return <NewspaperIcon className="size-5 text-primary" />;
  return <FileIcon className="size-5" />;
};

const linkIcon = (url: string) => {
  const v = url.toLowerCase();
  if (v.includes('youtube.com') || v.includes('youtu.be'))
    return <YouTubeIcon className="size-5 text-destructive" />;
  if (v.includes('linkedin.com')) return <LinkedInIcon className="size-5 text-primary" />;
  return <LinkIcon className="size-5" />;
};

export function PlanNewSeriesDialogV2({ open, onClose, onComplete }: Props) {
  const authUser = useAppSelector((s) => s.auth.user) as
    { activeWorkspaceId?: string | null } | null | undefined;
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
              typeof ev.message === 'string' && ev.message.trim()
                ? ev.message.trim()
                : 'Run failed';
            setStreamError(terminalError);
            setPanelPhase('error');
          }
        },
        {
          signal: ac.signal,
          idempotencyKey: `plan-${planRow.id}-${Date.now()}`,
        },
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
      onOpenChange={(nextOpen, details) => {
        // A stray click outside must not cancel a running generation.
        if (nextOpen || (details.reason === 'outside-press' && generating)) return;
        handleClose();
      }}
    >
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Plan new series</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          {preflightError ? (
            <Alert variant="warning" className="mb-4">
              <TriangleAlertIcon />
              <AlertDescription>{preflightError}</AlertDescription>
            </Alert>
          ) : null}

          {!generating && <Stepper steps={STEPS} activeStep={step} className="mb-2" />}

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
                <div className="flex flex-col gap-4">
                  <Field>
                    <FieldLabel htmlFor="topic">Topic</FieldLabel>
                    <Input
                      id="topic"
                      value={topic}
                      onChange={(e) => setTopic(e.target.value)}
                      required
                    />
                  </Field>
                  <div className="flex flex-col sm:flex-row gap-4">
                    <Field className="flex-1">
                      <FieldLabel htmlFor="series-goal">Goal (select or type your own)</FieldLabel>
                      <SuggestInput
                        id="series-goal"
                        suggestions={GOAL_OPTIONS}
                        value={goal}
                        onValueChange={setGoal}
                      />
                    </Field>
                    <Field className="flex-1">
                      <FieldLabel htmlFor="series-post-count">Number of posts</FieldLabel>
                      <OptionSelect
                        id="series-post-count"
                        className="w-full"
                        options={POST_COUNT_OPTIONS.map((n) => ({
                          value: String(n),
                          label: String(n),
                        }))}
                        value={String(postCount)}
                        onValueChange={(value) => setPostCount(Number(value))}
                      />
                    </Field>
                  </div>
                  <Field>
                    <FieldLabel htmlFor="series-audience">Audience</FieldLabel>
                    <TagInput
                      id="series-audience"
                      placeholder="Type an audience and press enter"
                      presets={AUDIENCE_PRESETS}
                      tags={audiences}
                      onTagsChange={setAudiences}
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="notes-or-more-details">Notes Or More Details</FieldLabel>
                    <Textarea
                      id="notes-or-more-details"
                      rows={4}
                      value={audienceNotes}
                      onChange={(e) => setAudienceNotes(e.target.value)}
                    />
                  </Field>
                </div>
              )}
              {step === 1 && (
                <div className="flex flex-col gap-5">
                  <div className="flex flex-col gap-2.5">
                    <div className="flex justify-between">
                      <h6 className="text-base font-medium">Notes</h6>
                      <Button
                        variant="outline"
                        onClick={() => setNotes((prev) => [...prev, { id: id(), text: '' }])}
                      >
                        <CirclePlusIcon data-icon="inline-start" />
                        Add Note
                      </Button>
                    </div>
                    {notes.map((n, i) => (
                      <Card className="gap-0 p-3" key={n.id}>
                        <div className="flex flex-col gap-2">
                          <div className="flex justify-between items-center">
                            <span className="text-xs">Note {i + 1}</span>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Remove note ${i + 1}`}
                              onClick={() =>
                                setNotes((prev) =>
                                  prev.length === 1 ? prev : prev.filter((x) => x.id !== n.id),
                                )
                              }
                            >
                              <Trash2Icon />
                            </Button>
                          </div>
                          <Field>
                            <FieldLabel htmlFor={`knowledge-note-${n.id}`}>
                              Knowledge note
                            </FieldLabel>
                            <Textarea
                              id={`knowledge-note-${n.id}`}
                              rows={4}
                              value={n.text}
                              onChange={(e) =>
                                setNotes((prev) =>
                                  prev.map((x) =>
                                    x.id === n.id ? { ...x, text: e.target.value } : x,
                                  ),
                                )
                              }
                            />
                          </Field>
                        </div>
                      </Card>
                    ))}
                  </div>
                  <div className="flex flex-col gap-2.5">
                    <div className="flex justify-between">
                      <h6 className="text-base font-medium">Upload Files</h6>
                      <Button variant="outline" render={<label />} nativeButton={false}>
                        <CirclePlusIcon data-icon="inline-start" />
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
                    </div>
                    {files.map((f, idx) => (
                      <Card className="gap-0 p-3" key={`${f.name}-${f.lastModified}-${idx}`}>
                        <div className="flex gap-2.5 items-center">
                          {fileIcon(f)}
                          <div className="min-w-0 flex-1">
                            <p className="text-sm truncate font-medium">{f.name}</p>
                            <span className="text-xs text-muted-foreground">
                              {Math.ceil(f.size / 1024)} KB
                            </span>
                          </div>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Remove ${f.name}`}
                            onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                          >
                            <Trash2Icon />
                          </Button>
                        </div>
                      </Card>
                    ))}
                  </div>
                  <Separator />
                  <div className="flex flex-col gap-2.5">
                    <div className="flex justify-between">
                      <h6 className="text-base font-medium">Links</h6>
                      <Button
                        variant="outline"
                        onClick={() => setLinks((prev) => [...prev, { id: id(), url: '' }])}
                      >
                        <CirclePlusIcon data-icon="inline-start" />
                        Add Link
                      </Button>
                    </div>
                    {links.map((l, i) => (
                      <Card className="gap-0 p-3" key={l.id}>
                        <div className="flex gap-2.5 items-start">
                          <div className="pt-8">{linkIcon(l.url)}</div>
                          <Field>
                            <FieldLabel
                              htmlFor={`knowledge-link-${l.id}`}
                            >{`Link ${i + 1}`}</FieldLabel>
                            <Input
                              id={`knowledge-link-${l.id}`}
                              value={l.url}
                              onChange={(e) =>
                                setLinks((prev) =>
                                  prev.map((x) =>
                                    x.id === l.id ? { ...x, url: e.target.value } : x,
                                  ),
                                )
                              }
                            />
                          </Field>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            className="mt-7"
                            aria-label={`Remove link ${i + 1}`}
                            onClick={() =>
                              setLinks((prev) =>
                                prev.length === 1 ? prev : prev.filter((x) => x.id !== l.id),
                              )
                            }
                          >
                            <Trash2Icon />
                          </Button>
                        </div>
                      </Card>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
        {!generating && (
          <DialogFooter>
            <Button variant="ghost" onClick={handleClose}>
              Cancel
            </Button>
            {step > 0 && (
              <Button variant="outline" onClick={() => setStep((s) => Math.max(s - 1, 0))}>
                Back
              </Button>
            )}
            {step < STEPS.length - 1 ? (
              <Button
                onClick={() => setStep((s) => Math.min(s + 1, STEPS.length - 1))}
                disabled={step === 0 && !canProceed}
              >
                Next
              </Button>
            ) : (
              <Button onClick={handleGenerateClick} disabled={!canProceed || !workspaceId}>
                <SparklesIcon data-icon="inline-start" />
                Generate Plan
              </Button>
            )}
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
