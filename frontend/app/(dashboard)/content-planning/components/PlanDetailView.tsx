'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';
import { useAppSelector } from '@/store/hooks';
import {
  getContentPlan,
  listWorkspaceUploads,
  uploadWorkspaceAssetFile,
  updateContentPlanManual,
  updateContentPlanStatus,
  type ContentPlanStatusUpdateValue,
  type ManualContentPlanPostInput,
  type WorkspaceUploadAsset,
} from '@/services/contentPlanningApi';
import { NappyPlanEditChatPanel } from './NappyPlanEditChatPanel';

import { readContentPlanFromRoute } from '../contentPlanSession';
import { mockContentPlans } from '../mockData';
import { mapApiContentPlanDetail } from '../planApiMappers';
import type { ContentPlan, ContentPlanItem } from '../types';
import {
  PlanAgent2DetailAccordions,
  PlanAgent2StrategyPanel,
  editablePostsFromAgent2,
} from './PlanAgent2DetailAccordions';
import { NewPostDialog } from '@/app/(dashboard)/content-planning/components/PlanNewPostDialog';
import {
  ClapperboardIcon,
  FileAudioIcon,
  FileIcon,
  FileTextIcon,
  ImageIcon,
  PanelRightIcon,
  PencilIcon,
  PinIcon,
  RefreshCwIcon,
  SparklesIcon,
  TriangleAlertIcon,
  XIcon,
} from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { OptionSelect } from '@/components/ui/option-select';
import { Separator } from '@/components/ui/separator';
import { Spinner } from '@/components/ui/spinner';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

interface PlanDetailViewProps {
  planId: string;
}

function nextStatus(current: ContentPlanItem['status']): ContentPlanItem['status'] {
  if (current === 'idea') return 'writing';
  if (current === 'writing') return 'ready';
  if (current === 'ready') return 'scheduled';
  if (current === 'scheduled') return 'published';
  return 'published';
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return iso;
  }
}

function normalizeHttpUrl(url: string): string {
  const t = url.trim();
  if (!t) return t;
  if (/^https?:\/\//i.test(t)) return t;
  return `https://${t}`;
}

function filenameFromAssetUrl(url: string): string {
  const base = String(url || '').trim();
  if (!base) return '';
  try {
    const u = new URL(base);
    const raw = u.pathname.split('/').pop() || '';
    return decodeURIComponent(raw) || base;
  } catch {
    const raw = base.split('/').pop() || base;
    return raw;
  }
}

function pickFileIcon(asset: WorkspaceUploadAsset | undefined): React.ReactNode {
  const mime = String(asset?.mimeType ?? '').toLowerCase();
  const url = String(asset?.url ?? '').toLowerCase();
  if (mime.includes('pdf') || url.endsWith('.pdf'))
    return <FileTextIcon className="size-5 text-destructive" />;
  if (mime.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg)$/.test(url))
    return <ImageIcon className="size-5 text-success" />;
  if (mime.startsWith('video/') || /\.(mp4|mov|avi|mkv|webm)$/.test(url))
    return <ClapperboardIcon className="size-5 text-primary" />;
  if (mime.startsWith('audio/') || /\.(mp3|wav|aac|m4a|ogg)$/.test(url))
    return <FileAudioIcon className="size-5 text-primary" />;
  if (
    mime.includes('text') ||
    mime.includes('json') ||
    mime.includes('word') ||
    mime.includes('document') ||
    /\.(txt|md|docx?|rtf|json|csv)$/.test(url)
  ) {
    return <FileTextIcon className="size-5" />;
  }
  return <FileIcon className="size-5" />;
}

const STATUS_OPTIONS: Array<{ value: ContentPlanStatusUpdateValue; label: string }> = [
  { value: 'draft', label: 'Draft' },
  { value: 'in_review', label: 'In review' },
  { value: 'approved', label: 'Approved' },
  { value: 'archived', label: 'Archived' },
];

/** Fixed to the right edge of the content panel, under the top bar. */
const NAPPY_PANEL_CLASS =
  'fixed inset-x-0 top-12 bottom-0 z-20 overflow-hidden border-l bg-card sm:left-auto sm:w-90 md:top-14 md:right-2 md:bottom-2 md:rounded-br-xl';

type NappyAiEditorPanelProps = {
  docked: boolean;
  topic?: string;
  goal?: string;
  workspaceId: string | null;
  planId: string;
  onToggleDock: () => void;
  onClose: () => void;
  onPlanApplied: () => void | Promise<void>;
};

function NappyAiEditorPanel({
  docked,
  topic,
  goal,
  workspaceId,
  planId,
  onToggleDock,
  onClose,
  onPlanApplied,
}: NappyAiEditorPanelProps) {
  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div className="flex items-center justify-between px-3 py-2.5 border-b">
        <div className="flex gap-2 items-center">
          <SparklesIcon className="size-4 text-primary" />
          <h6 className="text-sm font-semibold">Nappy AI Editor</h6>
        </div>
        <div className="flex gap-1">
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onToggleDock}
            title={docked ? 'Undock to drawer' : 'Dock as right sidebar'}
            aria-label={docked ? 'Undock to drawer' : 'Dock as right sidebar'}
          >
            {docked ? <PanelRightIcon /> : <PinIcon />}
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onClose}
            title="Close panel"
            aria-label="Close panel"
          >
            <XIcon />
          </Button>
        </div>
      </div>

      <div className="flex-1 min-h-0 px-2 pb-2 pt-1">
        {!workspaceId ? (
          <p className="text-sm text-muted-foreground p-2">
            Select a workspace to use chat editing.
          </p>
        ) : (
          <NappyPlanEditChatPanel
            workspaceId={workspaceId}
            planId={planId}
            topic={topic}
            goal={goal}
            onPlanApplied={onPlanApplied}
          />
        )}
      </div>
    </div>
  );
}

function uiStatusFromPlanStatus(status: ContentPlan['status']): ContentPlanStatusUpdateValue {
  if (status === 'completed') return 'approved';
  if (status === 'in_progress') return 'in_review';
  if (status === 'archived') return 'archived';
  return 'draft';
}

const STATUS_SELECT_CLASS: Record<ContentPlanStatusUpdateValue, string> = {
  draft: 'border-info/45 bg-info/10 text-info',
  in_review: 'border-warning/45 bg-warning/10 text-warning',
  approved: 'border-success/45 bg-success/10 text-success',
  archived: 'bg-muted text-muted-foreground',
};

export function PlanDetailView({ planId }: PlanDetailViewProps) {
  const authUser = useAppSelector((s) => s.auth.user) as
    { activeWorkspaceId?: string | null } | null | undefined;
  const workspaceId = authUser?.activeWorkspaceId ?? null;

  const [plan, setPlan] = React.useState<ContentPlan | null>(() => {
    const hydrated = readContentPlanFromRoute(planId);
    if (hydrated) return hydrated;
    return mockContentPlans.find((item) => item.id === planId) ?? null;
  });
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [updatingStatus, setUpdatingStatus] = React.useState(false);
  const [nappyOpen, setNappyOpen] = React.useState(false);
  const [nappyDocked, setNappyDocked] = React.useState(false);
  const [tab, setTab] = React.useState(0);
  const [manualEditMode, setManualEditMode] = React.useState(false);
  const [savingManual, setSavingManual] = React.useState(false);
  const [newPostOpen, setNewPostOpen] = React.useState(false);
  const [manualDraft, setManualDraft] = React.useState<{
    topic: string;
    goal: string;
    strategy: Record<string, unknown> | null;
    knowledgeNotes: string[];
    knowledgeLinks: string[];
    knowledgeAssetIds: string[];
    posts: (ManualContentPlanPostInput & { id: string })[];
  } | null>(null);
  const [workspaceUploadsById, setWorkspaceUploadsById] = React.useState<
    Record<string, WorkspaceUploadAsset>
  >({});
  const [uploadingKnowledgeFile, setUploadingKnowledgeFile] = React.useState(false);
  const [activeStrategyEditor, setActiveStrategyEditor] = React.useState<string | null>(null);
  const [manualBaseline, setManualBaseline] = React.useState<string>('');

  React.useEffect(() => {
    const hydrated = readContentPlanFromRoute(planId);
    if (hydrated) setPlan(hydrated);
    else setPlan(mockContentPlans.find((item) => item.id === planId) ?? null);
  }, [planId]);

  React.useEffect(() => {
    if (!workspaceId || !planId) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setLoadError(null);

    void (async () => {
      try {
        const { plan: row } = await getContentPlan(workspaceId, planId);
        if (cancelled) return;
        const mapped = mapApiContentPlanDetail(row);
        setPlan(mapped);
      } catch (e) {
        if (cancelled) return;
        const msg = e instanceof Error ? e.message : 'Failed to load plan';
        setLoadError(msg);
        const fallback =
          readContentPlanFromRoute(planId) ??
          mockContentPlans.find((item) => item.id === planId) ??
          null;
        setPlan(fallback);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [workspaceId, planId]);

  const reloadPlan = React.useCallback(async () => {
    if (!workspaceId || !planId) return;
    try {
      const { plan: row } = await getContentPlan(workspaceId, planId);
      setPlan(mapApiContentPlanDetail(row));
      setLoadError(null);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Failed to reload');
    }
  }, [workspaceId, planId]);

  React.useEffect(() => {
    if (!workspaceId) return;
    let cancelled = false;
    void (async () => {
      try {
        let cursor: string | undefined;
        const acc: WorkspaceUploadAsset[] = [];
        for (let i = 0; i < 10; i += 1) {
          const page = await listWorkspaceUploads(workspaceId, { limit: 50, cursor });
          acc.push(...page.items);
          if (!page.nextCursor) break;
          cursor = page.nextCursor;
        }
        if (cancelled) return;
        const byId: Record<string, WorkspaceUploadAsset> = {};
        for (const item of acc) byId[item.id] = item;
        setWorkspaceUploadsById(byId);
      } catch {
        if (!cancelled) setWorkspaceUploadsById({});
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [workspaceId]);

  React.useEffect(() => {
    if (!plan) return;
    const posts = editablePostsFromAgent2(plan.agent2);
    const nextDraft = {
      topic: plan.topic,
      goal: plan.goal,
      strategy: (plan.agent2?.strategy as Record<string, unknown> | null | undefined) ?? null,
      knowledgeNotes: plan.knowledgeNotes ?? [],
      knowledgeLinks: plan.knowledgeLinks ?? [],
      knowledgeAssetIds: plan.knowledgeAssetIds ?? [],
      posts,
    };
    setManualDraft(nextDraft);
    setManualBaseline(JSON.stringify(nextDraft));
    setManualEditMode(false);
  }, [plan]);

  const updateItem = (itemId: string, updater: (item: ContentPlanItem) => ContentPlanItem) => {
    setPlan((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        items: prev.items.map((item) => (item.id === itemId ? updater(item) : item)),
      };
    });
  };

  const onStatusChange = async (next: ContentPlanStatusUpdateValue) => {
    if (!workspaceId || !plan) return;
    const previous = plan.status;
    const optimistic: ContentPlan['status'] =
      next === 'approved' ? 'completed' : next === 'in_review' ? 'in_progress' : next;
    setPlan({ ...plan, status: optimistic });
    setUpdatingStatus(true);
    try {
      const { plan: updated } = await updateContentPlanStatus(workspaceId, plan.id, next);
      const raw = String(updated.status ?? '').toUpperCase();
      const mapped: ContentPlan['status'] =
        raw === 'COMPLETED'
          ? 'completed'
          : raw === 'IN_PROGRESS'
            ? 'in_progress'
            : raw === 'ARCHIVED'
              ? 'archived'
              : 'draft';
      setPlan((prev) => (prev ? { ...prev, status: mapped } : prev));
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to update status';
      setPlan((prev) => (prev ? { ...prev, status: previous } : prev));
      setLoadError(msg);
    } finally {
      setUpdatingStatus(false);
    }
  };

  const manualDirty = React.useMemo(() => {
    if (!manualDraft) return false;
    return JSON.stringify(manualDraft) !== manualBaseline;
  }, [manualDraft, manualBaseline]);

  const onSaveManual = async () => {
    if (!workspaceId || !plan || !manualDraft) return;
    setSavingManual(true);
    setLoadError(null);
    try {
      const { plan: updated } = await updateContentPlanManual(workspaceId, plan.id, {
        topic: manualDraft.topic,
        goal: manualDraft.goal,
        strategy: manualDraft.strategy ?? null,
        knowledgeBase: {
          notes: manualDraft.knowledgeNotes,
          links: manualDraft.knowledgeLinks,
          assetIds: manualDraft.knowledgeAssetIds,
        },
        posts: manualDraft.posts.map((post) => {
          const { id, ...rest } = post;
          void id;
          return rest;
        }),
      });
      const mapped = mapApiContentPlanDetail(updated);
      setPlan(mapped);
      const nextDraft = {
        topic: mapped.topic,
        goal: mapped.goal,
        strategy: (mapped.agent2?.strategy as Record<string, unknown> | null | undefined) ?? null,
        knowledgeNotes: mapped.knowledgeNotes ?? [],
        knowledgeLinks: mapped.knowledgeLinks ?? [],
        knowledgeAssetIds: mapped.knowledgeAssetIds ?? [],
        posts: editablePostsFromAgent2(mapped.agent2),
      };
      setManualDraft(nextDraft);
      setManualBaseline(JSON.stringify(nextDraft));
      setManualEditMode(false);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Failed to save manual edits');
    } finally {
      setSavingManual(false);
    }
  };

  const onDiscardManual = () => {
    if (!plan) return;
    const reset = {
      topic: plan.topic,
      goal: plan.goal,
      strategy: (plan.agent2?.strategy as Record<string, unknown> | null | undefined) ?? null,
      knowledgeNotes: plan.knowledgeNotes ?? [],
      knowledgeLinks: plan.knowledgeLinks ?? [],
      knowledgeAssetIds: plan.knowledgeAssetIds ?? [],
      posts: editablePostsFromAgent2(plan.agent2),
    };
    setManualDraft(reset);
    setManualBaseline(JSON.stringify(reset));
    setManualEditMode(false);
  };

  const openNewPostDialog = () => {
    setNewPostOpen(true);
  };

  const closeNewPostDialog = () => {
    setNewPostOpen(false);
  };

  const uploadKnowledgeFile = async (file: File) => {
    if (!workspaceId) return;
    setUploadingKnowledgeFile(true);
    setLoadError(null);
    try {
      const assetId = await uploadWorkspaceAssetFile(workspaceId, file);
      setManualDraft((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          knowledgeAssetIds: prev.knowledgeAssetIds.includes(assetId)
            ? prev.knowledgeAssetIds
            : [...prev.knowledgeAssetIds, assetId],
        };
      });
      const page = await listWorkspaceUploads(workspaceId, { limit: 50 });
      setWorkspaceUploadsById((prev) => {
        const next = { ...prev };
        for (const item of page.items) next[item.id] = item;
        return next;
      });
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Failed to upload knowledge file');
    } finally {
      setUploadingKnowledgeFile(false);
    }
  };

  const addNewPost = (postDraft: ManualContentPlanPostInput) => {
    setManualDraft((prev) => {
      if (!prev) return prev;
      const nextIndex = prev.posts.length + 1;

      return {
        ...prev,
        posts: [
          ...prev.posts,
          {
            id: `new-${Date.now()}-${nextIndex}`,
            ...postDraft,
          },
        ],
      };
    });
    setNewPostOpen(false);
  };

  if (!plan) {
    return (
      <Alert variant="warning">
        <TriangleAlertIcon />
        <AlertDescription>
          {loadError
            ? `Could not load this plan (${loadError}). If you opened an old demo link, try Content Planning from the list.`
            : 'This plan is not available.'}
        </AlertDescription>
      </Alert>
    );
  }

  const currentUiStatus = uiStatusFromPlanStatus(plan.status);

  return (
    <div className="w-full h-full min-h-0 min-w-0">
      <div
        className={cn(
          '@container/plan flex min-w-0 flex-1 flex-col gap-6',
          nappyOpen && nappyDocked && 'lg:pr-90',
        )}
      >
        {loadError ? (
          <Alert variant="warning">
            <TriangleAlertIcon />
            <AlertDescription>
              Could not sync with the server ({loadError}). Showing session cache or demo data when
              available.
            </AlertDescription>
          </Alert>
        ) : null}

        <div className="flex flex-col gap-4">
          <div
            className={cn(
              'flex flex-col justify-between gap-4 @4xl/plan:flex-row',
              manualEditMode ? '@4xl/plan:items-end' : '@4xl/plan:items-center',
            )}
          >
            <div className={cn('flex min-w-0 items-center gap-3', manualEditMode && 'flex-1')}>
              {loading ? <Spinner className="size-5.5" /> : null}
              {manualEditMode ? (
                <div className="grid w-full gap-4 @xl/plan:grid-cols-2">
                  <Field>
                    <FieldLabel htmlFor="plan-topic">Plan topic</FieldLabel>
                    <Input
                      id="plan-topic"
                      value={manualDraft?.topic ?? ''}
                      onChange={(e) =>
                        setManualDraft((prev) => (prev ? { ...prev, topic: e.target.value } : prev))
                      }
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="goal">Goal</FieldLabel>
                    <Input
                      id="goal"
                      value={manualDraft?.goal ?? ''}
                      onChange={(e) =>
                        setManualDraft((prev) => (prev ? { ...prev, goal: e.target.value } : prev))
                      }
                    />
                  </Field>
                </div>
              ) : (
                <h5 className="text-xl tracking-tight font-semibold">{plan.topic}</h5>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {manualEditMode ? (
                <>
                  <Button
                    size="sm"
                    onClick={() => void onSaveManual()}
                    disabled={!manualDirty || savingManual}
                  >
                    {savingManual ? 'Saving...' : 'Save'}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={onDiscardManual}
                    disabled={savingManual}
                  >
                    Discard
                  </Button>
                </>
              ) : (
                <>
                  <Badge variant="outline" className="border-primary/40 text-primary font-medium">
                    {plan.goal}
                  </Badge>
                  <Badge
                    variant="outline"
                    className="font-medium"
                  >{`${plan.postCount} posts`}</Badge>
                  <OptionSelect
                    aria-label="Plan status"
                    size="sm"
                    className={cn('min-w-32 font-medium', STATUS_SELECT_CLASS[currentUiStatus])}
                    options={STATUS_OPTIONS}
                    value={currentUiStatus}
                    onValueChange={(status) => void onStatusChange(status)}
                    disabled={updatingStatus}
                  />
                </>
              )}
              <Button
                variant={manualEditMode ? 'secondary' : 'outline'}
                size="sm"
                aria-pressed={manualEditMode}
                onClick={() => {
                  if (manualEditMode) onDiscardManual();
                  else setManualEditMode(true);
                }}
              >
                <PencilIcon data-icon="inline-start" />
                Edit manually
              </Button>
              <Button size="sm" onClick={() => setNappyOpen(true)}>
                <SparklesIcon data-icon="inline-start" />
                Chat with Nappy AI
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-muted-foreground">
            <p className="text-sm text-muted-foreground">
              Plan ID: <strong style={{ color: 'inherit' }}>{plan.id}</strong>
            </p>
            <p className="text-sm text-muted-foreground">
              Added: <strong style={{ color: 'inherit' }}>{formatDate(plan.createdAt)}</strong>
            </p>
            {plan.lastRunId ? (
              <p className="text-sm text-muted-foreground">
                Last run:{' '}
                <strong style={{ color: 'inherit' }}>{plan.lastRunId.slice(0, 8)}…</strong>
              </p>
            ) : null}
          </div>
        </div>

        <Tabs
          value={tab}
          onValueChange={setTab}
          className="gap-0 overflow-clip rounded-xl border bg-card text-card-foreground"
        >
          <div className="overflow-x-auto border-b px-2 py-1">
            <TabsList variant="line">
              <TabsTrigger value={0}>
                <span className="@lg/plan:hidden">Info</span>
                <span className="hidden @lg/plan:inline">Information</span>
              </TabsTrigger>
              <TabsTrigger value={1}>
                Knowledge<span className="hidden @lg/plan:inline">documents</span>
              </TabsTrigger>
              <TabsTrigger value={2}>
                Posts<span className="hidden @lg/plan:inline">& workflow</span>
                {` (${plan.items.length})`}
              </TabsTrigger>
            </TabsList>
          </div>

          <div className="flex flex-col @4xl/plan:flex-row @4xl/plan:items-stretch min-w-0">
            <div className="flex-1 min-w-0">
              <TabsContent value={0} className="p-4 sm:p-5">
                {plan.agent2 || manualEditMode ? (
                  <PlanAgent2DetailAccordions
                    agent2={plan.agent2}
                    workflowItems={plan.items}
                    manualEditMode={manualEditMode}
                    editablePosts={manualDraft?.posts ?? []}
                    onChangePost={(index, post) =>
                      setManualDraft((prev) => {
                        if (!prev) return prev;
                        const nextPosts = [...prev.posts];
                        nextPosts[index] = post;
                        return { ...prev, posts: nextPosts };
                      })
                    }
                    onDeletePost={(index) =>
                      setManualDraft((prev) => {
                        if (!prev) return prev;
                        return { ...prev, posts: prev.posts.filter((_, i) => i !== index) };
                      })
                    }
                    onAddPost={() => openNewPostDialog()}
                    hasUnsavedChanges={manualDirty}
                  />
                ) : (
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    No planner output is stored for this plan yet. Run a series from the list, or
                    open <strong>Posts & workflow</strong> for saved post rows.
                  </p>
                )}
              </TabsContent>

              <TabsContent value={1} className="p-4 sm:p-5">
                <div className="flex flex-col gap-4">
                  {(() => {
                    const notes = manualEditMode
                      ? (manualDraft?.knowledgeNotes ?? [])
                      : (plan.knowledgeNotes ?? []);
                    const links = manualEditMode
                      ? (manualDraft?.knowledgeLinks ?? [])
                      : (plan.knowledgeLinks ?? []);
                    const assetIds = manualEditMode
                      ? (manualDraft?.knowledgeAssetIds ?? [])
                      : (plan.knowledgeAssetIds ?? []);
                    return (
                      <>
                        <div className="flex flex-col gap-2">
                          <div className="flex gap-2 items-center justify-between">
                            <h6 className="text-sm font-semibold">Notes</h6>
                            {manualEditMode ? (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  setManualDraft((prev) =>
                                    prev
                                      ? { ...prev, knowledgeNotes: [...prev.knowledgeNotes, ''] }
                                      : prev,
                                  )
                                }
                              >
                                Add note
                              </Button>
                            ) : null}
                          </div>
                          {notes.length > 0 ? (
                            <div className="flex flex-col gap-1.5">
                              {notes.map((note, index) =>
                                manualEditMode ? (
                                  <div className="flex gap-1.5 items-start" key={`note-${index}`}>
                                    <Textarea
                                      rows={2}
                                      value={note}
                                      onChange={(e) =>
                                        setManualDraft((prev) => {
                                          if (!prev) return prev;
                                          const next = [...prev.knowledgeNotes];
                                          next[index] = e.target.value;
                                          return { ...prev, knowledgeNotes: next };
                                        })
                                      }
                                    />
                                    <Button
                                      variant="ghost"
                                      size="icon-sm"
                                      className="text-destructive"
                                      onClick={() =>
                                        setManualDraft((prev) => {
                                          if (!prev) return prev;
                                          return {
                                            ...prev,
                                            knowledgeNotes: prev.knowledgeNotes.filter(
                                              (_, i) => i !== index,
                                            ),
                                          };
                                        })
                                      }
                                    >
                                      <XIcon />
                                    </Button>
                                  </div>
                                ) : (
                                  <p
                                    className="text-sm text-foreground leading-relaxed"
                                    key={`note-${index}`}
                                  >
                                    • {note}
                                  </p>
                                ),
                              )}
                            </div>
                          ) : (
                            <p className="text-sm text-muted-foreground">No notes added yet.</p>
                          )}
                        </div>

                        {links.length > 0 ? (
                          <div className="flex flex-col gap-2">
                            <h6 className="text-sm font-semibold">Links</h6>
                            <div className="flex flex-col gap-1.5">
                              {links.map((link, index) => {
                                const href = normalizeHttpUrl(link);
                                return (
                                  <p
                                    className="text-sm leading-relaxed wrap-break-word"
                                    key={`${link}-${index}`}
                                  >
                                    <a
                                      href={href}
                                      target="_blank"
                                      rel="noreferrer"
                                      style={{ color: 'inherit' }}
                                    >
                                      {link}
                                    </a>
                                  </p>
                                );
                              })}
                            </div>
                          </div>
                        ) : null}

                        <div className="flex flex-col gap-2">
                          <div className="flex gap-2 items-center justify-between">
                            <h6 className="text-sm font-semibold">Uploaded files</h6>
                            {manualEditMode ? (
                              <Button
                                variant="outline"
                                size="sm"
                                render={<label />}
                                nativeButton={false}
                                disabled={uploadingKnowledgeFile}
                              >
                                {uploadingKnowledgeFile ? 'Uploading…' : 'Upload file'}
                                <input
                                  type="file"
                                  hidden
                                  onChange={(e) => {
                                    const f = e.target.files?.[0];
                                    if (f) void uploadKnowledgeFile(f);
                                    e.currentTarget.value = '';
                                  }}
                                />
                              </Button>
                            ) : null}
                          </div>
                          {assetIds.length > 0 ? (
                            <div className="flex flex-col gap-1.5">
                              {assetIds.map((assetId) => {
                                const asset = workspaceUploadsById[assetId];
                                const label = asset?.url
                                  ? filenameFromAssetUrl(asset.url)
                                  : assetId;
                                const href = asset?.url;
                                return (
                                  <div
                                    className="border bg-card text-card-foreground px-2 py-2 rounded-xl"
                                    key={assetId}
                                  >
                                    <div className="flex gap-2 items-center">
                                      <div className="w-8.5 h-8.5 rounded-lg flex items-center justify-center bg-primary/8 shrink-0">
                                        {pickFileIcon(asset)}
                                      </div>
                                      <div className="flex flex-col gap-0.5 flex-1 min-w-0">
                                        <p className="text-sm font-medium wrap-break-word">
                                          {href ? (
                                            <a
                                              href={href}
                                              target="_blank"
                                              rel="noreferrer"
                                              style={{ color: 'inherit' }}
                                            >
                                              {label}
                                            </a>
                                          ) : (
                                            label
                                          )}
                                        </p>
                                        {asset?.mimeType ? (
                                          <span className="text-xs text-muted-foreground">
                                            {asset.mimeType}
                                          </span>
                                        ) : null}
                                      </div>
                                      {manualEditMode ? (
                                        <Button
                                          variant="ghost"
                                          size="icon-sm"
                                          className="text-destructive"
                                          onClick={() =>
                                            setManualDraft((prev) => {
                                              if (!prev) return prev;
                                              return {
                                                ...prev,
                                                knowledgeAssetIds: prev.knowledgeAssetIds.filter(
                                                  (id) => id !== assetId,
                                                ),
                                              };
                                            })
                                          }
                                        >
                                          <XIcon />
                                        </Button>
                                      ) : null}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <p className="text-sm text-muted-foreground">
                              No uploaded files attached yet.
                            </p>
                          )}
                        </div>

                        {notes.length === 0 && links.length === 0 && assetIds.length === 0 ? (
                          <p className="text-sm text-muted-foreground">
                            No knowledge notes, links, or uploaded files were saved for this plan.
                          </p>
                        ) : null}
                      </>
                    );
                  })()}
                </div>
              </TabsContent>

              <TabsContent value={2} className="p-4 sm:p-5">
                <div className="flex flex-col gap-3">
                  {plan.items.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No post rows yet.</p>
                  ) : (
                    plan.items.map((item) => (
                      <Card className="gap-0 py-0 rounded-xl" key={item.id}>
                        <div className="p-4 last:pb-4">
                          <div className="flex flex-col gap-2.5">
                            <div className="flex flex-col sm:flex-row justify-between gap-2">
                              <div className="flex flex-col gap-1">
                                <span className="text-xs text-muted-foreground font-medium">
                                  {item.dayLabel}
                                </span>
                                <h6 className="text-base font-semibold">{item.title}</h6>
                              </div>
                              <div className="flex gap-2 flex-wrap">
                                <Badge variant="outline">{item.type}</Badge>
                                <Badge variant="secondary" className="capitalize">
                                  {item.status}
                                </Badge>
                              </div>
                            </div>
                            <p className="text-sm text-muted-foreground leading-relaxed">
                              {item.description}
                            </p>
                            <div className="flex flex-col sm:flex-row gap-2">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  updateItem(item.id, (current) => ({
                                    ...current,
                                    title: `${current.title} (Edited)`,
                                  }))
                                }
                              >
                                <PencilIcon data-icon="inline-start" />
                                Edit
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  updateItem(item.id, (current) => ({
                                    ...current,
                                    description:
                                      'Regenerated idea in frontend mode. Backend endpoint will provide live output.',
                                  }))
                                }
                              >
                                <RefreshCwIcon data-icon="inline-start" />
                                Regenerate
                              </Button>
                              <Button
                                size="sm"
                                onClick={() =>
                                  updateItem(item.id, (current) => ({
                                    ...current,
                                    status: nextStatus(current.status),
                                  }))
                                }
                              >
                                Create Post
                              </Button>
                            </div>
                          </div>
                        </div>
                      </Card>
                    ))
                  )}
                </div>
              </TabsContent>
            </div>

            <Separator className="block @4xl/plan:hidden" />
            <Separator className="hidden @4xl/plan:block" orientation="vertical" />

            <div className="shrink-0 w-full @4xl/plan:w-[42%] @4xl/plan:min-w-80 @4xl/plan:max-w-130 @min-[100rem]/plan:max-w-3xl px-4 sm:px-5 py-4 @4xl/plan:py-5">
              <PlanAgent2StrategyPanel
                strategy={
                  (manualEditMode ? manualDraft?.strategy : plan.agent2?.strategy) as
                    Record<string, unknown> | null | undefined
                }
                embedded
                editable={manualEditMode}
                activeEditor={activeStrategyEditor}
                onStartEdit={(key) => setActiveStrategyEditor(key)}
                onCommitField={(field, value) => {
                  if (!manualEditMode) return;
                  setManualDraft((prev) => {
                    if (!prev) return prev;
                    const current =
                      prev.strategy && typeof prev.strategy === 'object' ? prev.strategy : {};
                    return {
                      ...prev,
                      strategy: {
                        ...(current as Record<string, unknown>),
                        [field]: value,
                      },
                    };
                  });
                  setActiveStrategyEditor(null);
                }}
              />
            </div>
          </div>
        </Tabs>

        {nappyOpen && !nappyDocked
          ? createPortal(
              <div className={cn(NAPPY_PANEL_CLASS, 'shadow-lg')}>
                <NappyAiEditorPanel
                  docked={false}
                  topic={plan.topic}
                  goal={plan.goal}
                  workspaceId={workspaceId}
                  planId={plan.id}
                  onToggleDock={() => setNappyDocked(true)}
                  onClose={() => setNappyOpen(false)}
                  onPlanApplied={reloadPlan}
                />
              </div>,
              document.body,
            )
          : null}
      </div>

      {nappyOpen && nappyDocked
        ? createPortal(
            <div className={NAPPY_PANEL_CLASS}>
              <NappyAiEditorPanel
                docked
                topic={plan.topic}
                goal={plan.goal}
                workspaceId={workspaceId}
                planId={plan.id}
                onToggleDock={() => setNappyDocked(false)}
                onClose={() => setNappyOpen(false)}
                onPlanApplied={reloadPlan}
              />
            </div>,
            document.body,
          )
        : null}

      <NewPostDialog
        open={newPostOpen}
        nextIndex={(manualDraft?.posts.length ?? 0) + 1}
        onClose={closeNewPostDialog}
        onAdd={addNewPost}
      />
    </div>
  );
}
