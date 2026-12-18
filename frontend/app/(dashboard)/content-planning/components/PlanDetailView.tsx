'use client';

import * as React from 'react';
import AutoAwesomeRoundedIcon from '@mui/icons-material/AutoAwesomeRounded';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import CreateRoundedIcon from '@mui/icons-material/CreateRounded';
import ImageOutlinedIcon from '@mui/icons-material/ImageOutlined';
import InsertDriveFileOutlinedIcon from '@mui/icons-material/InsertDriveFileOutlined';
import MovieOutlinedIcon from '@mui/icons-material/MovieOutlined';
import PictureAsPdfOutlinedIcon from '@mui/icons-material/PictureAsPdfOutlined';
import PushPinOutlinedIcon from '@mui/icons-material/PushPinOutlined';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import AudioFileOutlinedIcon from '@mui/icons-material/AudioFileOutlined';
import ViewSidebarOutlinedIcon from '@mui/icons-material/ViewSidebarOutlined';
import {
  Alert,
  alpha,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Divider,
  FormControl,
  IconButton,
  MenuItem,
  Paper,
  Select,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import type { Theme } from '@mui/material/styles';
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
import { TOPBAR_HEIGHT } from '@/constants/layout';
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
  if (mime.includes('pdf') || url.endsWith('.pdf')) return <PictureAsPdfOutlinedIcon color="error" />;
  if (mime.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg)$/.test(url)) return <ImageOutlinedIcon color="success" />;
  if (mime.startsWith('video/') || /\.(mp4|mov|avi|mkv|webm)$/.test(url)) return <MovieOutlinedIcon color="primary" />;
  if (mime.startsWith('audio/') || /\.(mp3|wav|aac|m4a|ogg)$/.test(url)) return <AudioFileOutlinedIcon color="secondary" />;
  if (
    mime.includes('text') ||
    mime.includes('json') ||
    mime.includes('word') ||
    mime.includes('document') ||
    /\.(txt|md|docx?|rtf|json|csv)$/.test(url)
  ) {
    return <DescriptionOutlinedIcon color="action" />;
  }
  return <InsertDriveFileOutlinedIcon color="action" />;
}

const STATUS_OPTIONS: Array<{ value: ContentPlanStatusUpdateValue; label: string }> = [
  { value: 'draft', label: 'Draft' },
  { value: 'in_review', label: 'In review' },
  { value: 'approved', label: 'Approved' },
  { value: 'archived', label: 'Archived' },
];

const NAPPY_PANEL_WIDTH = 360;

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
    <Stack sx={{ height: '100%', overflow: 'hidden' }}>
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        sx={{ px: 1.5, py: 1.25, borderBottom: 1, borderColor: 'divider' }}
      >
        <Stack direction="row" spacing={1} alignItems="center">
          <AutoAwesomeRoundedIcon color="primary" fontSize="small" />
          <Typography variant="subtitle2" fontWeight={700}>
            Nappy AI Editor
          </Typography>
        </Stack>
        <Stack direction="row" spacing={0.5}>
          <IconButton size="small" onClick={onToggleDock} title={docked ? 'Undock to drawer' : 'Dock as right sidebar'}>
            {docked ? <ViewSidebarOutlinedIcon fontSize="small" /> : <PushPinOutlinedIcon fontSize="small" />}
          </IconButton>
          <IconButton size="small" onClick={onClose} title="Close panel">
            <CloseRoundedIcon fontSize="small" />
          </IconButton>
        </Stack>
      </Stack>

      <Box sx={{ flex: 1, minHeight: 0, px: 1, pb: 1, pt: 0.5 }}>
        {!workspaceId ? (
          <Typography variant="body2" color="text.secondary" sx={{ p: 1 }}>
            Select a workspace to use chat editing.
          </Typography>
        ) : (
          <NappyPlanEditChatPanel
            workspaceId={workspaceId}
            planId={planId}
            topic={topic}
            goal={goal}
            onPlanApplied={onPlanApplied}
          />
        )}
      </Box>
    </Stack>
  );
}

function uiStatusFromPlanStatus(status: ContentPlan['status']): ContentPlanStatusUpdateValue {
  if (status === 'completed') return 'approved';
  if (status === 'in_progress') return 'in_review';
  if (status === 'archived') return 'archived';
  return 'draft';
}

function statusSelectSx(status: ContentPlanStatusUpdateValue) {
  return (t: Theme) => {
    const main =
      status === 'approved'
        ? t.palette.success.main
        : status === 'in_review'
          ? t.palette.warning.main
          : status === 'archived'
            ? t.palette.grey[700]
            : t.palette.info.main;
    return {
      height: 32,
      borderRadius: 16,
      color: main,
      bgcolor: alpha(main, 0.08),
      fontWeight: 600,
      fontSize: '0.8125rem',
      '& .MuiOutlinedInput-notchedOutline': { borderColor: alpha(main, 0.45) },
      '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: alpha(main, 0.7) },
      '&.Mui-focused .MuiOutlinedInput-notchedOutline': { borderColor: main, borderWidth: 1 },
      '& .MuiSelect-select': {
        py: '6px',
        pl: 1.25,
        pr: 3.5,
        display: 'flex',
        alignItems: 'center',
      },
      '& .MuiSelect-icon': { color: alpha(main, 0.9) },
    };
  };
}

export function PlanDetailView({ planId }: PlanDetailViewProps) {
  const authUser = useAppSelector((s) => s.auth.user) as { activeWorkspaceId?: string | null } | null | undefined;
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
  const [workspaceUploadsById, setWorkspaceUploadsById] = React.useState<Record<string, WorkspaceUploadAsset>>({});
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
        const fallback = readContentPlanFromRoute(planId) ?? mockContentPlans.find((item) => item.id === planId) ?? null;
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
        raw === 'COMPLETED' ? 'completed' : raw === 'IN_PROGRESS' ? 'in_progress' : raw === 'ARCHIVED' ? 'archived' : 'draft';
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
      <Alert severity="warning" variant="outlined">
        {loadError
          ? `Could not load this plan (${loadError}). If you opened an old demo link, try Content Planning from the list.`
          : 'This plan is not available.'}
      </Alert>
    );
  }

  const currentUiStatus = uiStatusFromPlanStatus(plan.status);

  return (
    <Box sx={{ width: '100%', height: '100%', minHeight: 0, minWidth: 0 }}>
      <Stack
        spacing={3}
        sx={{
          flex: 1,
          minWidth: 0,
          pr: nappyOpen && nappyDocked ? { lg: `${NAPPY_PANEL_WIDTH}px` } : undefined,
        }}
      >
      {loadError ? (
        <Alert severity="warning" variant="outlined" sx={{ borderRadius: 2 }}>
          Could not sync with the server ({loadError}). Showing session cache or demo data when available.
        </Alert>
      ) : null}

      <Stack spacing={2}>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} justifyContent="space-between" alignItems={{ xs: 'flex-start', md: 'center' }}>
          <Stack direction="row" spacing={1.5} alignItems="center" sx={{ minWidth: 0 }}>
            {loading ? <CircularProgress size={22} thickness={5} /> : null}
            {manualEditMode ? (
              <TextField
                size="small"
                label="Plan topic"
                value={manualDraft?.topic ?? ''}
                onChange={(e) =>
                  setManualDraft((prev) => (prev ? { ...prev, topic: e.target.value } : prev))
                }
                sx={{ minWidth: { xs: 260, md: 420 } }}
              />
            ) : (
              <Typography variant="h5" fontWeight={700} sx={{ letterSpacing: -0.02 }}>
                {plan.topic}
              </Typography>
            )}
          </Stack>
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            {manualEditMode ? (
              <>
                <TextField
                  size="small"
                  label="Goal"
                  value={manualDraft?.goal ?? ''}
                  onChange={(e) =>
                    setManualDraft((prev) => (prev ? { ...prev, goal: e.target.value } : prev))
                  }
                  sx={{ minWidth: 240 }}
                />
                <Button
                  size="small"
                  variant="contained"
                  onClick={() => void onSaveManual()}
                  disabled={!manualDirty || savingManual}
                  sx={{ height: 32, borderRadius: 16, px: 1.5, textTransform: 'none' }}
                >
                  {savingManual ? 'Saving...' : 'Save'}
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  onClick={onDiscardManual}
                  disabled={savingManual}
                  sx={{ height: 32, borderRadius: 16, px: 1.5, textTransform: 'none' }}
                >
                  Discard
                </Button>
              </>
            ) : (
              <>
                <Chip label={plan.goal} color="primary" variant="outlined" sx={{ fontWeight: 600 }} />
                <Chip label={`${plan.postCount} posts`} variant="outlined" sx={{ fontWeight: 500 }} />
                <FormControl size="small" sx={{ minWidth: 132 }}>
                  <Select
                    size="small"
                    value={currentUiStatus}
                    onChange={(e) => void onStatusChange(e.target.value as ContentPlanStatusUpdateValue)}
                    disabled={updatingStatus}
                    sx={statusSelectSx(currentUiStatus)}
                  >
                    {STATUS_OPTIONS.map((opt) => (
                      <MenuItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </>
            )}
            <Chip
              clickable
              icon={<CreateRoundedIcon fontSize="small" />}
              label="Edit Manually"
              color={manualEditMode ? 'primary' : 'default'}
              variant="outlined"
              onClick={() => {
                if (manualEditMode) onDiscardManual();
                else setManualEditMode(true);
              }}
              sx={{ fontWeight: 600 }}
            />
            <Chip
              clickable
              icon={<AutoAwesomeRoundedIcon fontSize="small" />}
              label="Edit/Chat with Nappy AI"
              color="secondary"
              variant="outlined"
              onClick={() => setNappyOpen(true)}
              sx={{ fontWeight: 600 }}
            />
          </Stack>
        </Stack>

        <Stack direction="row" flexWrap="wrap" columnGap={2} rowGap={0.75} sx={{ typography: 'body2', color: 'text.secondary' }}>
          <Typography variant="body2" color="text.secondary">
            Plan ID: <strong style={{ color: 'inherit' }}>{plan.id}</strong>
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Added: <strong style={{ color: 'inherit' }}>{formatDate(plan.createdAt)}</strong>
          </Typography>
          {plan.lastRunId ? (
            <Typography variant="body2" color="text.secondary">
              Last run: <strong style={{ color: 'inherit' }}>{plan.lastRunId.slice(0, 8)}…</strong>
            </Typography>
          ) : null}
        </Stack>

      </Stack>

      <Paper
        elevation={0}
        sx={{
          borderRadius: 2,
          border: 1,
          borderColor: 'divider',
          overflow: 'hidden',
          boxShadow: (t) => `0 1px 4px ${alpha(t.palette.common.black, 0.06)}`,
        }}
      >
        <Tabs
          value={tab}
          onChange={(_, v) => setTab(v)}
          variant="scrollable"
          scrollButtons="auto"
          sx={{
            px: 1,
            borderBottom: 1,
            borderColor: 'divider',
            '& .MuiTab-root': { textTransform: 'none', fontWeight: 600, minHeight: 48 },
            '& .Mui-selected': { color: 'primary.main' },
          }}
        >
          <Tab label="Information" id="plan-tab-0" aria-controls="plan-tabpanel-0" />
          <Tab label="Knowledge documents" id="plan-tab-1" aria-controls="plan-tabpanel-1" />
          <Tab label={`Posts & workflow (${plan.items.length})`} id="plan-tab-2" aria-controls="plan-tabpanel-2" />
        </Tabs>

        <Box
          sx={{
            display: 'flex',
            flexDirection: { xs: 'column', lg: 'row' },
            alignItems: { lg: 'stretch' },
            minWidth: 0,
          }}
        >
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Box role="tabpanel" hidden={tab !== 0} id="plan-tabpanel-0" aria-labelledby="plan-tab-0" sx={{ p: { xs: 2, sm: 2.5 } }}>
              {tab === 0 ? (
                plan.agent2 || manualEditMode ? (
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
                    onAddPost={() =>
                      openNewPostDialog()
                    }
                    hasUnsavedChanges={manualDirty}
                  />
                ) : (
                  <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.65 }}>
                    No planner output is stored for this plan yet. Run a series from the list, or open{' '}
                    <strong>Posts & workflow</strong> for saved post rows.
                  </Typography>
                )
              ) : null}
            </Box>

            <Box role="tabpanel" hidden={tab !== 1} id="plan-tabpanel-1" aria-labelledby="plan-tab-1" sx={{ p: { xs: 2, sm: 2.5 } }}>
              {tab === 1 ? (
                <Stack spacing={2}>
                  {(() => {
                    const notes = manualEditMode ? (manualDraft?.knowledgeNotes ?? []) : (plan.knowledgeNotes ?? []);
                    const links = manualEditMode ? (manualDraft?.knowledgeLinks ?? []) : (plan.knowledgeLinks ?? []);
                    const assetIds = manualEditMode ? (manualDraft?.knowledgeAssetIds ?? []) : (plan.knowledgeAssetIds ?? []);
                    return (
                      <>
                        <Stack spacing={1}>
                          <Stack direction="row" spacing={1} alignItems="center" justifyContent="space-between">
                            <Typography variant="subtitle2" fontWeight={700}>
                              Notes
                            </Typography>
                            {manualEditMode ? (
                              <Button
                                size="small"
                                variant="outlined"
                                onClick={() =>
                                  setManualDraft((prev) =>
                                    prev ? { ...prev, knowledgeNotes: [...prev.knowledgeNotes, ''] } : prev
                                  )
                                }
                              >
                                Add note
                              </Button>
                            ) : null}
                          </Stack>
                          {notes.length > 0 ? (
                            <Stack spacing={0.75}>
                              {notes.map((note, index) =>
                                manualEditMode ? (
                                  <Stack key={`note-${index}`} direction="row" spacing={0.75} alignItems="flex-start">
                                    <TextField
                                      size="small"
                                      fullWidth
                                      multiline
                                      minRows={2}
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
                                    <IconButton
                                      size="small"
                                      color="error"
                                      onClick={() =>
                                        setManualDraft((prev) => {
                                          if (!prev) return prev;
                                          return {
                                            ...prev,
                                            knowledgeNotes: prev.knowledgeNotes.filter((_, i) => i !== index),
                                          };
                                        })
                                      }
                                    >
                                      <CloseRoundedIcon fontSize="small" />
                                    </IconButton>
                                  </Stack>
                                ) : (
                                  <Typography key={`note-${index}`} variant="body2" color="text.primary" sx={{ lineHeight: 1.65 }}>
                                    • {note}
                                  </Typography>
                                )
                              )}
                            </Stack>
                          ) : (
                            <Typography variant="body2" color="text.secondary">
                              No notes added yet.
                            </Typography>
                          )}
                        </Stack>

                        {links.length > 0 ? (
                          <Stack spacing={1}>
                            <Typography variant="subtitle2" fontWeight={700}>
                              Links
                            </Typography>
                            <Stack spacing={0.75}>
                              {links.map((link, index) => {
                                const href = normalizeHttpUrl(link);
                                return (
                                  <Typography key={`${link}-${index}`} variant="body2" sx={{ lineHeight: 1.65, wordBreak: 'break-word' }}>
                                    <a href={href} target="_blank" rel="noreferrer" style={{ color: 'inherit' }}>
                                      {link}
                                    </a>
                                  </Typography>
                                );
                              })}
                            </Stack>
                          </Stack>
                        ) : null}

                        <Stack spacing={1}>
                          <Stack direction="row" spacing={1} alignItems="center" justifyContent="space-between">
                            <Typography variant="subtitle2" fontWeight={700}>
                              Uploaded files
                            </Typography>
                            {manualEditMode ? (
                              <Button component="label" size="small" variant="outlined" disabled={uploadingKnowledgeFile}>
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
                          </Stack>
                          {assetIds.length > 0 ? (
                            <Stack spacing={0.75}>
                              {assetIds.map((assetId) => {
                                const asset = workspaceUploadsById[assetId];
                                const label = asset?.url ? filenameFromAssetUrl(asset.url) : assetId;
                                const href = asset?.url;
                                return (
                                  <Paper
                                    key={assetId}
                                    variant="outlined"
                                    sx={{ px: 1.1, py: 0.9, borderRadius: 1.25, borderColor: 'divider' }}
                                  >
                                    <Stack direction="row" spacing={1} alignItems="center">
                                      <Box
                                        sx={{
                                          width: 34,
                                          height: 34,
                                          borderRadius: 1,
                                          display: 'flex',
                                          alignItems: 'center',
                                          justifyContent: 'center',
                                          bgcolor: (t) => alpha(t.palette.primary.main, 0.08),
                                          flexShrink: 0,
                                        }}
                                      >
                                        {pickFileIcon(asset)}
                                      </Box>
                                      <Stack spacing={0.2} sx={{ flex: 1, minWidth: 0 }}>
                                        <Typography variant="body2" sx={{ fontWeight: 600, lineHeight: 1.35, wordBreak: 'break-word' }}>
                                          {href ? (
                                            <a href={href} target="_blank" rel="noreferrer" style={{ color: 'inherit' }}>
                                              {label}
                                            </a>
                                          ) : (
                                            label
                                          )}
                                        </Typography>
                                        {asset?.mimeType ? (
                                          <Typography variant="caption" color="text.secondary">
                                            {asset.mimeType}
                                          </Typography>
                                        ) : null}
                                      </Stack>
                                      {manualEditMode ? (
                                        <IconButton
                                          size="small"
                                          color="error"
                                          onClick={() =>
                                            setManualDraft((prev) => {
                                              if (!prev) return prev;
                                              return {
                                                ...prev,
                                                knowledgeAssetIds: prev.knowledgeAssetIds.filter((id) => id !== assetId),
                                              };
                                            })
                                          }
                                        >
                                          <CloseRoundedIcon fontSize="small" />
                                        </IconButton>
                                      ) : null}
                                    </Stack>
                                  </Paper>
                                );
                              })}
                            </Stack>
                          ) : (
                            <Typography variant="body2" color="text.secondary">
                              No uploaded files attached yet.
                            </Typography>
                          )}
                        </Stack>

                        {notes.length === 0 && links.length === 0 && assetIds.length === 0 ? (
                          <Typography variant="body2" color="text.secondary">
                            No knowledge notes, links, or uploaded files were saved for this plan.
                          </Typography>
                        ) : null}
                      </>
                    );
                  })()}
                </Stack>
              ) : null}
            </Box>

            <Box role="tabpanel" hidden={tab !== 2} id="plan-tabpanel-2" aria-labelledby="plan-tab-2" sx={{ p: { xs: 2, sm: 2.5 } }}>
              {tab === 2 ? (
                <Stack spacing={1.5}>
                  {plan.items.length === 0 ? (
                    <Typography variant="body2" color="text.secondary">
                      No post rows yet.
                    </Typography>
                  ) : (
                    plan.items.map((item) => (
                      <Card key={item.id} variant="outlined" sx={{ borderRadius: 2, borderColor: 'divider' }}>
                        <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
                          <Stack spacing={1.25}>
                            <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" gap={1}>
                              <Stack spacing={0.5}>
                                <Typography variant="caption" color="text.secondary" fontWeight={600}>
                                  {item.dayLabel}
                                </Typography>
                                <Typography variant="subtitle1" fontWeight={700}>
                                  {item.title}
                                </Typography>
                              </Stack>
                              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                                <Chip label={item.type} size="small" variant="outlined" />
                                <Chip label={item.status} size="small" sx={{ textTransform: 'capitalize' }} />
                              </Stack>
                            </Stack>
                            <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.6 }}>
                              {item.description}
                            </Typography>
                            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                              <Button
                                size="small"
                                variant="outlined"
                                startIcon={<CreateRoundedIcon fontSize="small" />}
                                onClick={() =>
                                  updateItem(item.id, (current) => ({
                                    ...current,
                                    title: `${current.title} (Edited)`,
                                  }))
                                }
                              >
                                Edit
                              </Button>
                              <Button
                                size="small"
                                variant="outlined"
                                startIcon={<RefreshRoundedIcon fontSize="small" />}
                                onClick={() =>
                                  updateItem(item.id, (current) => ({
                                    ...current,
                                    description:
                                      'Regenerated idea in frontend mode. Backend endpoint will provide live output.',
                                  }))
                                }
                              >
                                Regenerate
                              </Button>
                              <Button
                                size="small"
                                variant="contained"
                                onClick={() =>
                                  updateItem(item.id, (current) => ({
                                    ...current,
                                    status: nextStatus(current.status),
                                  }))
                                }
                              >
                                Create Post
                              </Button>
                            </Stack>
                          </Stack>
                        </CardContent>
                      </Card>
                    ))
                  )}
                </Stack>
              ) : null}
            </Box>
          </Box>

          <Divider sx={{ display: { xs: 'block', lg: 'none' } }} />
          <Divider orientation="vertical" flexItem sx={{ display: { xs: 'none', lg: 'block' } }} />

          <Box
            sx={{
              flexShrink: 0,
              width: { xs: '100%', lg: '42%' },
              minWidth: { lg: 320 },
              maxWidth: { lg: 520 },
              px: { xs: 2, sm: 2.5 },
              py: { xs: 2, lg: 2.5 },
            }}
          >
            <PlanAgent2StrategyPanel
              strategy={(manualEditMode ? manualDraft?.strategy : plan.agent2?.strategy) as Record<string, unknown> | null | undefined}
              embedded
              editable={manualEditMode}
              activeEditor={activeStrategyEditor}
              onStartEdit={(key) => setActiveStrategyEditor(key)}
              onCommitField={(field, value) => {
                if (!manualEditMode) return;
                setManualDraft((prev) => {
                  if (!prev) return prev;
                  const current = prev.strategy && typeof prev.strategy === 'object' ? prev.strategy : {};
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
          </Box>

        </Box>
      </Paper>

      {nappyOpen && !nappyDocked ? (
        <Box
          sx={{
            position: 'fixed',
            right: 0,
            top: `${TOPBAR_HEIGHT.DEFAULT}px`,
            width: NAPPY_PANEL_WIDTH,
            maxWidth: '90vw',
            height: `calc(100dvh - ${TOPBAR_HEIGHT.DEFAULT}px)`,
            zIndex: (t) => t.zIndex.appBar + 2,
            bgcolor: 'background.paper',
            borderLeft: 1,
            borderColor: 'divider',
            boxShadow: (t) => t.shadows[8],
            overflow: 'hidden',
          }}
        >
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
        </Box>
      ) : null}
      </Stack>

      {nappyOpen && nappyDocked ? (
        <Box
          sx={{
            position: 'fixed',
            right: 0,
            top: `${TOPBAR_HEIGHT.DEFAULT}px`,
            width: NAPPY_PANEL_WIDTH,
            maxWidth: '90vw',
            height: `calc(100dvh - ${TOPBAR_HEIGHT.DEFAULT}px)`,
            zIndex: (t) => t.zIndex.appBar - 1,
            bgcolor: 'background.paper',
            borderLeft: 1,
            borderColor: 'divider',
            overflow: 'hidden',
          }}
        >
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
        </Box>
      ) : null}

      <NewPostDialog
        open={newPostOpen}
        nextIndex={(manualDraft?.posts.length ?? 0) + 1}
        onClose={closeNewPostDialog}
        onAdd={addNewPost}
      />
    </Box>
  );
}
