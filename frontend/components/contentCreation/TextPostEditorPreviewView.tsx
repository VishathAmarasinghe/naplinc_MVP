'use client';

import * as React from 'react';
import { useColorMode } from '@/components/ThemeProvider';
import { useAppSelector } from '@/store/hooks';
import { selectAuth } from '@/store/slices/auth/authSelectors';
import { emitToast } from '@/utils/toastEvents';
import { useRouter } from 'next/navigation';
import {
  getPreviewFrameWidthPx,
  getSeeMoreCharCutoff,
  LINKEDIN_POST_CHAR_MAX,
  PREVIEW_FRAME_WIDTH_DESKTOP_PX,
  PREVIEW_FRAME_WIDTH_MOBILE_PX,
  PREVIEW_FRAME_WIDTH_TABLET_PX,
  type PreviewDevice,
} from '@/lib/linkedinPreviewSpec';
import { toLinkedInBoldUnicode, toLinkedInItalicUnicode } from '@/lib/linkedinUnicodeFormat';
import { markdownEmphasisToLinkedInUnicode } from '@/lib/markdownLinkedInNormalize';
import type { PostQualityReviewDTO } from '@/services/postGenerationTypes';
import { postGenerationService } from '@/services/postGenerationService';
import { APIService } from '@/services/api';
import { PostQualityScorePopover } from './PostQualityScorePopover';
import { EditorEmojiPopover } from './EditorEmojiPopover';
import { EditorConversationFloatingCard } from './editor/EditorConversationFloatingCard';
import { getIdeationChatSessionIdFromIntake } from './editor/editorConversationUtils';
import {
  ArrowLeftIcon,
  BoldIcon,
  ClockIcon,
  Columns3Icon,
  CopyIcon,
  GlobeIcon,
  ImageIcon,
  InfoIcon,
  ItalicIcon,
  ListIcon,
  ListOrderedIcon,
  MessageSquareIcon,
  MessageSquareTextIcon,
  MonitorIcon,
  Repeat2Icon,
  Rows3Icon,
  SendIcon,
  SmartphoneIcon,
  SmileIcon,
  TabletIcon,
  ThumbsUpIcon,
  TriangleAlertIcon,
  UploadIcon,
} from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

export type { PreviewDevice };

export type TextPostEditorPreviewViewProps = {
  initialPostText: string;
  validation: { ok: boolean; issues: string[] };
  onBackToInputs: () => void;
  workspaceId: string;
  runId: string;
  initialQualityReview?: PostQualityReviewDTO | null;
};

function replaceSelectionWithMapped(
  textarea: HTMLTextAreaElement,
  value: string,
  mapFn: (s: string) => string,
  setValue: (next: string) => void,
) {
  const start = textarea.selectionStart;
  const end = textarea.selectionEnd;
  const sel = value.slice(start, end);
  if (!sel) return;
  const mapped = mapFn(sel);
  const next = value.slice(0, start) + mapped + value.slice(end);
  setValue(next);
  requestAnimationFrame(() => {
    textarea.focus();
    textarea.setSelectionRange(start, start + mapped.length);
  });
}

function insertAtCursor(
  textarea: HTMLTextAreaElement,
  value: string,
  insert: string,
  setValue: (next: string) => void,
) {
  const start = textarea.selectionStart;
  const next = value.slice(0, start) + insert + value.slice(start);
  setValue(next);
  const caret = start + insert.length;
  requestAnimationFrame(() => {
    textarea.focus();
    textarea.setSelectionRange(caret, caret);
  });
}

function formatAutosavedTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(
      new Date(iso),
    );
  } catch {
    return iso;
  }
}

export function TextPostEditorPreviewView({
  initialPostText,
  validation,
  onBackToInputs,
  workspaceId,
  runId,
  initialQualityReview = null,
}: TextPostEditorPreviewViewProps) {
  const { mode: colorMode } = useColorMode();
  const { user } = useAppSelector(selectAuth);
  const router = useRouter();
  const studioUrl = (process.env.NEXT_PUBLIC_STUDIO_URL || '').trim();
  const [postText, setPostText] = React.useState(() =>
    markdownEmphasisToLinkedInUnicode(initialPostText).slice(0, LINKEDIN_POST_CHAR_MAX),
  );
  const [persistedText, setPersistedText] = React.useState(() =>
    markdownEmphasisToLinkedInUnicode(initialPostText).slice(0, LINKEDIN_POST_CHAR_MAX),
  );
  const postTextRef = React.useRef(postText);
  const debounceTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveAbortRef = React.useRef<AbortController | null>(null);

  const [autosaveStatus, setAutosaveStatus] = React.useState<'idle' | 'saving' | 'saved' | 'error'>(
    'idle',
  );
  const [lastAutosavedAtIso, setLastAutosavedAtIso] = React.useState<string | null>(null);
  const [autosaveError, setAutosaveError] = React.useState<string | null>(null);
  const [emojiAnchorEl, setEmojiAnchorEl] = React.useState<HTMLElement | null>(null);

  React.useEffect(() => {
    postTextRef.current = postText;
  }, [postText]);

  const draftDirty = postText !== persistedText;

  const [device, setDevice] = React.useState<PreviewDevice>('mobile');
  const [layoutSplit, setLayoutSplit] = React.useState(true);
  const [seeMoreOpen, setSeeMoreOpen] = React.useState(false);
  const textareaRef = React.useRef<HTMLTextAreaElement | null>(null);
  const [addImageOpen, setAddImageOpen] = React.useState(false);
  const [addImageTab, setAddImageTab] = React.useState<'ai' | 'upload' | 'unsplash' | 'embed'>(
    'ai',
  );
  const [qualityScoreAnchorEl, setQualityScoreAnchorEl] = React.useState<HTMLElement | null>(null);
  const [lastOverallScore, setLastOverallScore] = React.useState<number | null>(
    () => initialQualityReview?.overallScore ?? null,
  );
  const [conversationOpen, setConversationOpen] = React.useState(false);
  const [ideationSessionId, setIdeationSessionId] = React.useState<string | null>(null);
  const [intakeResolved, setIntakeResolved] = React.useState(false);

  React.useEffect(() => {
    setLastOverallScore(initialQualityReview?.overallScore ?? null);
  }, [initialQualityReview]);

  React.useEffect(() => {
    setQualityScoreAnchorEl(null);
    setEmojiAnchorEl(null);
    setConversationOpen(false);
    setIdeationSessionId(null);
    setIntakeResolved(false);
  }, [workspaceId, runId]);

  React.useEffect(() => {
    if (!workspaceId.trim() || !runId.trim()) {
      setIntakeResolved(true);
      return;
    }

    let cancelled = false;
    void postGenerationService
      .getRun(workspaceId, runId)
      .then((run) => {
        if (cancelled) return;
        setIdeationSessionId(getIdeationChatSessionIdFromIntake(run.intake));
      })
      .catch(() => {
        if (!cancelled) setIdeationSessionId(null);
      })
      .finally(() => {
        if (!cancelled) setIntakeResolved(true);
      });

    return () => {
      cancelled = true;
    };
  }, [runId, workspaceId]);

  React.useEffect(() => {
    setSeeMoreOpen(false);
  }, [device]);

  React.useEffect(() => {
    const next = markdownEmphasisToLinkedInUnicode(initialPostText).slice(
      0,
      LINKEDIN_POST_CHAR_MAX,
    );
    setPostText(next);
    setPersistedText(next);
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    saveAbortRef.current?.abort();
    setAutosaveStatus('idle');
    setAutosaveError(null);
    setLastAutosavedAtIso(null);
  }, [initialPostText]);

  React.useEffect(() => {
    return () => {
      saveAbortRef.current?.abort();
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
    };
  }, []);

  React.useEffect(() => {
    if (!workspaceId.trim() || !runId.trim()) return;
    if (postText === persistedText) return;

    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);

    debounceTimerRef.current = setTimeout(() => {
      debounceTimerRef.current = null;
      const textToSave = postTextRef.current;

      saveAbortRef.current?.abort();
      const ac = new AbortController();
      saveAbortRef.current = ac;

      setAutosaveStatus('saving');
      setAutosaveError(null);

      void postGenerationService
        .saveDraftPostText(workspaceId, runId, textToSave, ac.signal)
        .then((res) => {
          if (ac.signal.aborted) return;
          if (postTextRef.current !== textToSave) return;
          setPersistedText(textToSave);
          setLastAutosavedAtIso(res.savedAt);
          setAutosaveStatus('saved');
        })
        .catch((e: unknown) => {
          if (
            typeof e === 'object' &&
            e !== null &&
            'code' in e &&
            (e as { code?: string }).code === 'ERR_CANCELED'
          ) {
            return;
          }
          if (ac.signal.aborted) return;
          setAutosaveStatus('error');
          setAutosaveError(APIService.getErrorMessage(e));
        });
    }, 1200);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
    };
  }, [postText, persistedText, workspaceId, runId]);

  const displayName =
    (typeof user?.name === 'string' && user.name.trim()) ||
    (typeof user?.firstName === 'string' && `${user.firstName} ${user?.lastName ?? ''}`.trim()) ||
    (typeof user?.email === 'string' && user.email.split('@')[0]) ||
    'Your Name';

  const previewFramePx = getPreviewFrameWidthPx(device);
  const seeMoreChars = getSeeMoreCharCutoff(device);
  const previewBody = postText.trim();
  const truncated = !seeMoreOpen && previewBody.length > seeMoreChars;
  const previewShown = truncated ? `${previewBody.slice(0, seeMoreChars).trimEnd()}…` : previewBody;

  const charCount = postText.length;
  const atOrOverLimit = charCount >= LINKEDIN_POST_CHAR_MAX;

  const handleCopy = async () => {
    if (!postText.trim() || typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(postText);
      emitToast('Copied To Clipboard.', 'success');
    } catch {
      emitToast('Copy Failed.', 'error');
    }
  };

  const toolbarAction = (fn: () => void) => {
    const el = textareaRef.current;
    if (!el) return;
    fn();
  };

  const addImageDialog = (
    <Dialog open={addImageOpen} onOpenChange={setAddImageOpen}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Add Image</DialogTitle>
        </DialogHeader>
        <Tabs value={addImageTab} onValueChange={(v) => setAddImageTab(v as typeof addImageTab)}>
          <TabsList className="max-w-full justify-start overflow-x-auto">
            <TabsTrigger value="ai">AI</TabsTrigger>
            <TabsTrigger value="upload">Upload image</TabsTrigger>
            <TabsTrigger value="unsplash">Search Unsplash</TabsTrigger>
            <TabsTrigger value="embed">Embed link</TabsTrigger>
          </TabsList>

          <TabsContent value="ai" className="flex flex-col gap-4 pt-2">
            <h6 className="text-lg tracking-tight font-semibold">Generate Images With AI Agents</h6>

            <img
              className="w-full max-h-50 object-contain rounded-xl"
              src="/AI_image_generation.png"
              alt="AI Image Generation"
            />
            <p className="text-sm text-center text-muted-foreground leading-relaxed">
              Our Advanced Agents Will Generate A Scroll-Stopping Visual (Grid Or Carousel-Style)
              That Matches Your Post, Tone, And Brand Direction. You Will Have Full Control To Edit
              Every Card, Text, Color, And Layout Before You Export.
            </p>
            <div className="flex justify-center">
              <Button
                onClick={() => {
                  setAddImageOpen(false);
                  if (studioUrl) {
                    window.open(studioUrl, '_blank', 'noopener,noreferrer');
                    return;
                  }
                  router.push('/content-creation/naplinc-studio');
                }}
              >
                Generate My Image
              </Button>
            </div>
            <Alert variant="info">
              <InfoIcon />
              <AlertDescription>
                Image Generation Is Coming Next. This Dialog Prepares The UI Flow For The Full
                Agentic Pipeline.
              </AlertDescription>
            </Alert>
          </TabsContent>

          <TabsContent value="upload" className="flex flex-col gap-2 pt-2">
            <h6 className="text-lg tracking-tight font-semibold">Upload Image</h6>
            <p className="text-sm text-muted-foreground">Upload Support Will Be Added Here.</p>
          </TabsContent>

          <TabsContent value="unsplash" className="flex flex-col gap-2 pt-2">
            <h6 className="text-lg tracking-tight font-semibold">Search Unsplash</h6>
            <p className="text-sm text-muted-foreground">Unsplash Search Will Be Added Here.</p>
          </TabsContent>

          <TabsContent value="embed" className="flex flex-col gap-2 pt-2">
            <h6 className="text-lg tracking-tight font-semibold">Embed Link</h6>
            <p className="text-sm text-muted-foreground">Link Embeds Will Be Added Here.</p>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );

  // On phones the two panes stack at their natural height and the page scrolls.
  const editorPane = (
    <div
      className={cn(
        'flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden bg-card',
        layoutSplit && 'max-md:flex-none',
      )}
    >
      <div className="flex gap-2 items-center flex-wrap shrink-0 px-4 py-2.5 border-b">
        <h6 className="text-base font-semibold">Write Post</h6>
        <Badge variant="outline">Draft</Badge>
        <Badge
          variant="outline"
          className={cn('tabular-nums', atOrOverLimit && 'border-warning text-warning')}
        >
          {`${charCount.toLocaleString()} / ${LINKEDIN_POST_CHAR_MAX.toLocaleString()}`}
        </Badge>
        <div className="flex-1" />
        {workspaceId.trim() && runId.trim() ? (
          <Tooltip>
            <TooltipTrigger
              render={
                <span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!ideationSessionId || !intakeResolved}
                    onClick={() => setConversationOpen(true)}
                  >
                    <MessageSquareIcon data-icon="inline-start" />
                    Conversation
                  </Button>
                </span>
              }
            />
            <TooltipContent>
              {ideationSessionId
                ? 'View and continue the Ideation Chat for this post'
                : intakeResolved
                  ? 'This post was not created from Ideation Chat'
                  : 'Loading conversation link…'}
            </TooltipContent>
          </Tooltip>
        ) : null}
        {workspaceId.trim() && runId.trim() ? (
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="outline"
                  size="sm"
                  onClick={({ currentTarget }) =>
                    setQualityScoreAnchorEl((open) => (open ? null : currentTarget))
                  }
                >
                  <MessageSquareTextIcon data-icon="inline-start" />
                  {lastOverallScore != null
                    ? `Check Score · ${lastOverallScore % 1 === 0 ? String(Math.round(lastOverallScore)) : lastOverallScore.toFixed(1)}/10`
                    : 'Check Score'}
                </Button>
              }
            />
            <TooltipContent>
              {lastOverallScore != null
                ? `Last Overall Score ${lastOverallScore % 1 === 0 ? String(Math.round(lastOverallScore)) : lastOverallScore.toFixed(1)}/10 — Open For Details`
                : 'Ai Quality Score For This Draft'}
            </TooltipContent>
          </Tooltip>
        ) : (
          <Tooltip>
            <TooltipTrigger
              render={
                <span>
                  <Button variant="outline" size="sm" disabled>
                    <MessageSquareTextIcon data-icon="inline-start" />
                    Check Score
                  </Button>
                </span>
              }
            />
            <TooltipContent>Open A Saved Or Generated Run To Enable Post Scoring</TooltipContent>
          </Tooltip>
        )}
        <ToggleGroup
          variant="outline"
          size="sm"
          spacing={0}
          aria-label="Editor layout"
          value={[layoutSplit ? 'split' : 'editor']}
          onValueChange={(v) => v[0] && setLayoutSplit(v[0] === 'split')}
        >
          <ToggleGroupItem value="split" aria-label="Split View">
            <Columns3Icon className="size-4" />
          </ToggleGroupItem>
          <ToggleGroupItem value="editor" aria-label="Editor Only">
            <Rows3Icon className="size-4" />
          </ToggleGroupItem>
        </ToggleGroup>
      </div>

      <div className="flex gap-1 shrink-0 px-2 py-1.5 border-b flex-wrap">
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Bold Unicode"
                onClick={() =>
                  toolbarAction(() => {
                    const el = textareaRef.current!;
                    replaceSelectionWithMapped(el, postText, toLinkedInBoldUnicode, setPostText);
                  })
                }
              >
                <BoldIcon />
              </Button>
            }
          />
          <TooltipContent>Bold (Unicode For LinkedIn — Select Text)</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Italic Unicode"
                onClick={() =>
                  toolbarAction(() => {
                    const el = textareaRef.current!;
                    replaceSelectionWithMapped(el, postText, toLinkedInItalicUnicode, setPostText);
                  })
                }
              >
                <ItalicIcon />
              </Button>
            }
          />
          <TooltipContent>Italic (Unicode For LinkedIn — Select Text)</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Insert Emoji"
                onClick={({ currentTarget }) =>
                  setEmojiAnchorEl((open) => (open ? null : currentTarget))
                }
              >
                <SmileIcon />
              </Button>
            }
          />
          <TooltipContent>Insert Emoji</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Bullet List"
                onClick={() =>
                  toolbarAction(() => {
                    const el = textareaRef.current!;
                    insertAtCursor(el, postText, '\n• ', setPostText);
                  })
                }
              >
                <ListIcon />
              </Button>
            }
          />
          <TooltipContent>Bullet Line</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Numbered List"
                onClick={() =>
                  toolbarAction(() => {
                    const el = textareaRef.current!;
                    insertAtCursor(el, postText, '\n1. ', setPostText);
                  })
                }
              >
                <ListOrderedIcon />
              </Button>
            }
          />
          <TooltipContent>Numbered Line</TooltipContent>
        </Tooltip>
        <div className="flex-1" />
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Copy"
                onClick={() => void handleCopy()}
                disabled={!postText.trim()}
              >
                <CopyIcon />
              </Button>
            }
          />
          <TooltipContent>Copy Post</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Add Image"
                onClick={() => {
                  setAddImageTab('ai');
                  setAddImageOpen(true);
                }}
              >
                <ImageIcon />
              </Button>
            }
          />
          <TooltipContent>Add Image</TooltipContent>
        </Tooltip>
      </div>

      <div className="flex-1 min-h-0 overflow-auto">
        <span className="text-xs text-muted-foreground px-4 pt-2 pb-1 block">
          LinkedIn Allows Up To {LINKEDIN_POST_CHAR_MAX.toLocaleString()} Characters. Bold And
          Italic Use Unicode When You Select Text And Use The Toolbar.
        </span>

        <Textarea
          ref={textareaRef}
          aria-label="Post text"
          value={postText}
          onChange={(e) => setPostText(e.target.value.slice(0, LINKEDIN_POST_CHAR_MAX))}
          placeholder="Write Or Refine Your LinkedIn Post…"
          maxLength={LINKEDIN_POST_CHAR_MAX}
          className="min-h-60 resize-none rounded-none border-0 px-4 py-3 leading-relaxed shadow-none focus-visible:ring-0 sm:min-h-80 md:min-h-[min(560px,45vh)] md:text-base dark:bg-transparent"
        />

        {!validation.ok && (validation.issues?.length ?? 0) > 0 ? (
          <Alert variant="warning" className="mx-4 mb-2">
            <TriangleAlertIcon />
            <AlertDescription>
              {(validation.issues ?? []).map((issue) => (
                <div className="text-sm" key={issue}>
                  {issue}
                </div>
              ))}
            </AlertDescription>
          </Alert>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-2 items-center justify-between shrink-0 px-4 py-3 border-t bg-card">
        <p className="text-sm text-muted-foreground flex-1 basis-56 font-medium">
          {!workspaceId.trim() || !runId.trim()
            ? 'Open A Saved Run To Autosave Draft Text To Your Workspace.'
            : autosaveStatus === 'saving'
              ? 'Saving Draft…'
              : autosaveStatus === 'error'
                ? `Autosave Failed — ${autosaveError ?? 'Unknown Error'}`
                : draftDirty
                  ? 'Autosave Runs Shortly After You Stop Typing.'
                  : lastAutosavedAtIso
                    ? `Autosaved · ${formatAutosavedTime(lastAutosavedAtIso)}`
                    : 'Draft Ready — Edits Autosave Automatically.'}
        </p>
        <div className="flex gap-3 items-center shrink-0">
          <Button variant="outline" onClick={() => emitToast('Scheduling Is Coming Soon.', 'info')}>
            <ClockIcon data-icon="inline-start" />
            Schedule
          </Button>
          <Button onClick={() => emitToast('Publishing Is Coming Soon.', 'info')}>
            <UploadIcon data-icon="inline-start" />
            Publish Post
          </Button>
        </div>
      </div>
      <EditorEmojiPopover
        anchorEl={emojiAnchorEl}
        open={Boolean(emojiAnchorEl)}
        onClose={() => setEmojiAnchorEl(null)}
        paletteMode={colorMode}
        onPickEmoji={(emoji) =>
          toolbarAction(() => {
            const el = textareaRef.current!;
            insertAtCursor(el, postText, emoji, setPostText);
          })
        }
      />
      {workspaceId.trim() && runId.trim() ? (
        <PostQualityScorePopover
          anchorEl={qualityScoreAnchorEl}
          onClose={() => setQualityScoreAnchorEl(null)}
          onReview={(text, signal) =>
            postGenerationService.scoreQualityReview(workspaceId, runId, text, signal)
          }
          onRemediate={(input, signal) =>
            postGenerationService.remediateQualityReview(workspaceId, runId, input, signal)
          }
          postText={postText}
          initialQualityReview={initialQualityReview}
          onReplacePostText={(next) =>
            setPostText(markdownEmphasisToLinkedInUnicode(next).slice(0, LINKEDIN_POST_CHAR_MAX))
          }
          onReviewSaved={(r) => setLastOverallScore(r.overallScore)}
        />
      ) : null}
      {ideationSessionId && workspaceId.trim() && runId.trim() ? (
        <EditorConversationFloatingCard
          open={conversationOpen}
          onClose={() => setConversationOpen(false)}
          workspaceId={workspaceId}
          sessionId={ideationSessionId}
          runId={runId}
          onPostTextRegenerated={(next) => {
            const normalized = markdownEmphasisToLinkedInUnicode(next).slice(
              0,
              LINKEDIN_POST_CHAR_MAX,
            );
            setPostText(normalized);
            setPersistedText(normalized);
          }}
        />
      ) : null}
    </div>
  );

  const previewPane = (
    <div className="flex-1 max-md:flex-none min-h-0 min-w-0 flex flex-col overflow-hidden bg-card">
      <div className="flex flex-col gap-2 shrink-0 px-4 py-2.5 border-b">
        <div className="flex gap-2 items-center flex-wrap">
          <h6 className="text-base font-semibold">Preview</h6>
          <Badge variant="outline" className="tabular-nums">{`Frame ${previewFramePx}px`}</Badge>
          <div className="flex-1" />
          <ToggleGroup
            variant="outline"
            size="sm"
            spacing={0}
            value={[device]}
            onValueChange={(v) => v[0] && setDevice(v[0] as PreviewDevice)}
            aria-label="Preview Device"
          >
            <ToggleGroupItem value="mobile" aria-label="Mobile">
              <SmartphoneIcon className="size-4" />
            </ToggleGroupItem>
            <ToggleGroupItem value="tablet" aria-label="Tablet">
              <TabletIcon className="size-4" />
            </ToggleGroupItem>
            <ToggleGroupItem value="desktop" aria-label="Desktop">
              <MonitorIcon className="size-4" />
            </ToggleGroupItem>
          </ToggleGroup>
          <Tooltip>
            <TooltipTrigger
              render={
                <span>
                  <Button variant="outline" size="sm" disabled>
                    Feedback
                  </Button>
                </span>
              }
            />
            <TooltipContent>Coming Soon</TooltipContent>
          </Tooltip>
        </div>
      </div>

      <div className="flex-1 overflow-auto flex justify-center items-start py-4 px-2 bg-border/40">
        <div
          className={cn('max-w-full mx-auto', device === 'mobile' ? 'px-1' : 'px-0')}
          style={{ width: previewFramePx }}
        >
          <span className="text-xs text-muted-foreground block mb-1.5 text-center">
            {device === 'mobile' && `Mobile · ~${seeMoreChars} Characters Before "See More"`}
            {device === 'tablet' &&
              `Tablet · ~${seeMoreChars} Characters Before "See More" (Estimate)`}
            {device === 'desktop' &&
              `Desktop Feed Column · ~${seeMoreChars} Characters Before "See More"`}
          </span>
          <div className="text-card-foreground shadow-md rounded-xl overflow-hidden bg-card border w-full">
            <div className="flex flex-col gap-2 p-4">
              <div className="flex gap-3 items-start">
                <Avatar className="size-12">
                  <AvatarFallback>{displayName.slice(0, 1).toUpperCase()}</AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <div className="flex gap-1 items-center flex-wrap">
                    <h6 className="text-sm font-semibold leading-tight">{displayName}</h6>
                    <span className="text-xs text-muted-foreground flex items-center gap-0.5">
                      · 1st
                    </span>
                    <GlobeIcon className="size-3.5 text-muted-foreground" aria-hidden />
                  </div>
                  <span className="text-xs text-muted-foreground">Now ·</span>
                </div>
              </div>

              <div className="text-sm whitespace-pre-wrap wrap-break-word text-foreground">
                {previewShown || 'Your Post Will Appear Here.'}
              </div>

              {truncated ? (
                <Button
                  variant="ghost"
                  size="sm"
                  className="-mt-0.5 min-w-0 self-start"
                  onClick={() => setSeeMoreOpen(true)}
                >
                  … See More
                </Button>
              ) : null}
              {seeMoreOpen && previewBody.length > seeMoreChars ? (
                <Button
                  variant="ghost"
                  size="sm"
                  className="-mt-0.5 min-w-0 self-start"
                  onClick={() => setSeeMoreOpen(false)}
                >
                  See Less
                </Button>
              ) : null}
            </div>
            <Separator />
            <div className="flex gap-4 items-center px-4 py-2 text-muted-foreground">
              <div className="flex gap-1.5 items-center">
                <img className="h-4.5 w-auto block" src="/post-reactions.svg" alt="Reactions" />
                <span className="text-xs">88</span>
              </div>
              <span className="text-xs">4 Comments</span>
              <span className="text-xs">1 Repost</span>
            </div>
            <Separator />
            <div className="flex justify-around py-2 text-muted-foreground">
              <div className="flex flex-col gap-0.5 items-center flex-1">
                <ThumbsUpIcon className="size-5" />
                <span className="text-xs">Like</span>
              </div>
              <div className="flex flex-col gap-0.5 items-center flex-1">
                <MessageSquareIcon className="size-5" />
                <span className="text-xs">Comment</span>
              </div>
              <div className="flex flex-col gap-0.5 items-center flex-1">
                <Repeat2Icon className="size-5" />
                <span className="text-xs">Repost</span>
              </div>
              <div className="flex flex-col gap-0.5 items-center flex-1">
                <SendIcon className="size-5" />
                <span className="text-xs">Send</span>
              </div>
            </div>
          </div>
          <span className="text-xs text-muted-foreground block mt-2.5 text-center">
            Preview Widths Match Typical Feed Columns ({PREVIEW_FRAME_WIDTH_MOBILE_PX} /{' '}
            {PREVIEW_FRAME_WIDTH_TABLET_PX} / {PREVIEW_FRAME_WIDTH_DESKTOP_PX} px). Post Limit{' '}
            {LINKEDIN_POST_CHAR_MAX.toLocaleString()} Characters; See More Cutoffs ~
            {getSeeMoreCharCutoff('mobile')} / {getSeeMoreCharCutoff('tablet')} /{' '}
            {getSeeMoreCharCutoff('desktop')} (Approximate).
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {addImageDialog}
      <div className="flex-1 min-h-0 min-w-0 h-full w-full max-w-none self-stretch flex flex-col overflow-hidden bg-card">
        <div className="flex items-center shrink-0 w-full border-b bg-card">
          <Button
            variant="ghost"
            size="icon-sm"
            className="ml-2"
            onClick={onBackToInputs}
            aria-label="Back"
          >
            <ArrowLeftIcon />
          </Button>
        </div>

        {layoutSplit ? (
          <div className="flex flex-col md:flex-row flex-1 min-h-0 w-full overflow-auto md:overflow-hidden items-stretch">
            {editorPane}
            <Separator className="hidden md:block" orientation="vertical" />
            <Separator className="block md:hidden" />
            {previewPane}
          </div>
        ) : (
          <div className="flex-1 min-h-0 w-full overflow-hidden flex flex-col">{editorPane}</div>
        )}
      </div>
    </>
  );
}
