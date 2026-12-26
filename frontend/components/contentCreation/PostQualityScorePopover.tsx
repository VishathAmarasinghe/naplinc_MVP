'use client';

import * as React from 'react';
import { Loader } from '@/components/ai';
import type { PostQualityReviewDTO } from '@/services/postGenerationTypes';
import { APIService } from '@/services/api';
import { emitToast } from '@/utils/toastEvents';
import { sha256HexUtf8 } from '@/lib/postQualityHash';
import {
  CircleAlertIcon,
  CircleCheckIcon,
  CircleIcon,
  SparklesIcon,
  ThumbsUpIcon,
  TriangleAlertIcon,
  XIcon,
} from 'lucide-react';
import { Alert, AlertAction, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTitle } from '@/components/ui/popover';
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

export type PostQualityScorePopoverProps = {
  anchorEl: HTMLElement | null;
  onClose: () => void;
  /** Asks the AI for a score of this text. */
  onReview: (text: string, signal: AbortSignal) => Promise<PostQualityReviewDTO>;
  /** Asks the AI to rewrite the text for one part of the score. */
  onRemediate: (
    input: { postText: string; metricId: string; improvements: string[] },
    signal: AbortSignal,
  ) => Promise<{ postText: string }>;
  postText: string;
  initialQualityReview?: PostQualityReviewDTO | null;
  onReplacePostText: (next: string) => void;
  /** Fires after a successful score run so the trigger button can show the latest overall score. */
  onReviewSaved?: (review: PostQualityReviewDTO) => void;
};

function metricScoreLabel(score: number | null): string {
  if (score === null) return 'N/A';
  return `${score}/10`;
}

function verdictCopy(overall: number): { title: string; subtitle: string } {
  if (overall >= 8.5) {
    return {
      title: 'Strong Draft',
      subtitle: 'Your post lands well. Use the notes below if you want an extra polish pass.',
    };
  }
  if (overall >= 7) {
    return {
      title: 'Good Work',
      subtitle: 'Your post is in good shape. Please Check The Suggestions Below.',
    };
  }
  if (overall >= 5.5) {
    return {
      title: 'Solid Start',
      subtitle: 'A Few Focused Edits Below Could Lift Clarity And Engagement.',
    };
  }
  return {
    title: 'Keep Refining',
    subtitle: 'Work Through The Improvements Below To Bring This Draft Up A Tier.',
  };
}

export function PostQualityScorePopover({
  anchorEl,
  onClose,
  onReview,
  onRemediate,
  postText,
  initialQualityReview,
  onReplacePostText,
  onReviewSaved,
}: PostQualityScorePopoverProps) {
  const [review, setReview] = React.useState<PostQualityReviewDTO | null>(
    initialQualityReview ?? null,
  );
  const [loading, setLoading] = React.useState(false);
  const [remediatingId, setRemediatingId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const abortRef = React.useRef<AbortController | null>(null);
  const [currentHash, setCurrentHash] = React.useState<string | null>(null);

  const open = Boolean(anchorEl);

  React.useEffect(() => {
    if (anchorEl) setError(null);
  }, [anchorEl]);

  React.useEffect(() => {
    setReview(initialQualityReview ?? null);
  }, [initialQualityReview]);

  React.useEffect(() => {
    let cancelled = false;
    void sha256HexUtf8(postText).then((h) => {
      if (!cancelled) setCurrentHash(h || null);
    });
    return () => {
      cancelled = true;
    };
  }, [postText]);

  const stale = Boolean(
    review && currentHash && review.postTextSha256 && currentHash !== review.postTextSha256,
  );

  const handleClose = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setLoading(false);
    onClose();
  };

  const handleScore = async () => {
    if (!postText.trim()) {
      emitToast('Write Some Post Text Before Scoring.', 'warning');
      return;
    }
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    setLoading(true);
    setError(null);
    try {
      const next = await onReview(postText, ac.signal);
      setReview(next);
      onReviewSaved?.(next);
    } catch (e: unknown) {
      if (ac.signal.aborted) return;
      setError(APIService.getErrorMessage(e));
    } finally {
      if (!ac.signal.aborted) setLoading(false);
      abortRef.current = null;
    }
  };

  const handleCancel = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setLoading(false);
  };

  const handleRemediate = async (metricId: string, improvements: string[]) => {
    if (!postText.trim()) return;
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    setRemediatingId(metricId);
    setError(null);
    try {
      const out = await onRemediate({ postText, metricId, improvements }, ac.signal);
      onReplacePostText(out.postText);
      emitToast('Draft Updated From AI Suggestions.', 'success');
    } catch (e: unknown) {
      if (ac.signal.aborted) return;
      emitToast(APIService.getErrorMessage(e), 'error');
    } finally {
      if (!ac.signal.aborted) setRemediatingId(null);
      abortRef.current = null;
    }
  };

  const progressPct = review ? Math.min(100, Math.max(0, (review.overallScore / 10) * 100)) : 0;
  const verdict = review ? verdictCopy(review.overallScore) : null;
  const displayWhole = review ? Math.round(review.overallScore * 10) / 10 : 0;

  return (
    <Popover
      open={open}
      onOpenChange={(next, details) => {
        // The toolbar button toggles the popover itself.
        if (!next && !anchorEl?.contains(details.event.target as Node | null)) handleClose();
      }}
    >
      <PopoverContent
        anchor={anchorEl}
        align="start"
        className="max-h-[min(82vh,640px)] w-[min(100vw-24px,452px)] gap-0 overflow-hidden p-0"
      >
        <PopoverTitle className="shrink-0 border-b px-4 py-2.5 text-sm font-semibold">
          LinkedIn Post Quality
        </PopoverTitle>
        <div className="min-h-0 flex-1 overflow-auto p-4">
          {loading ? (
            <div className="flex flex-col gap-4 items-center py-8">
              <div className="text-primary flex justify-center">
                <Loader size={22} />
              </div>
              <p className="text-sm text-muted-foreground text-center">Scoring Your Post…</p>
              <Button variant="ghost" size="sm" onClick={handleCancel}>
                Cancel
              </Button>
            </div>
          ) : null}

          {!loading && error ? (
            <Alert variant="destructive" className="mb-4">
              <CircleAlertIcon />
              <AlertDescription>{error}</AlertDescription>
              <AlertAction>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label="Dismiss"
                  onClick={() => setError(null)}
                >
                  <XIcon />
                </Button>
              </AlertAction>
            </Alert>
          ) : null}

          {!loading && !review ? (
            <div className="flex flex-col gap-4 py-2">
              <p className="text-sm text-muted-foreground leading-relaxed">
                Run A Structured Review Across Ten Dimensions. Feedback Is Grounded In Your Current
                Draft.
              </p>
              <Button onClick={() => void handleScore()} disabled={!postText.trim()}>
                Run Quality Review
              </Button>
            </div>
          ) : null}

          {!loading && review && verdict ? (
            <div className="flex flex-col gap-0">
              {stale ? (
                <Alert variant="warning" className="mb-4">
                  <TriangleAlertIcon />
                  <AlertDescription>
                    This Score Reflects An Earlier Draft. Run The Review Again To Refresh.
                  </AlertDescription>
                </Alert>
              ) : null}

              <div className="pb-4">
                <span className="text-xs text-muted-foreground font-medium uppercase">
                  Overall Score
                </span>
                <div className="flex gap-1 items-baseline mt-1.5 mb-2.5">
                  <span className="text-4xl font-semibold leading-none">
                    {displayWhole % 1 === 0
                      ? String(Math.round(displayWhole))
                      : displayWhole.toFixed(1)}
                  </span>
                  <span className="text-sm text-muted-foreground font-medium">/10</span>
                </div>
                <Progress value={progressPct} />
                <div className="flex gap-2 items-start mt-4">
                  <ThumbsUpIcon className="size-5.5 text-muted-foreground mt-0.5" />
                  <div>
                    <h6 className="text-sm font-semibold">{verdict.title}</h6>
                    <p className="text-sm text-muted-foreground mt-0.5 leading-relaxed">
                      {verdict.subtitle}
                    </p>
                  </div>
                </div>
                <p className="text-sm text-muted-foreground mt-3.5 leading-relaxed">
                  {review.overallSummary}
                </p>
              </div>

              <Separator className="my-1" />

              <span className="text-xs text-muted-foreground font-medium uppercase pt-4 pb-3">
                Criteria Breakdown
              </span>

              <div className="flex flex-col gap-0 pb-2">
                {review.metrics.map((m, idx) => {
                  const hasImprovements = m.improvements.length > 0;
                  const busy = remediatingId === m.metricId;
                  const scored = m.score !== null;
                  const isLast = idx === review.metrics.length - 1;

                  return (
                    <div className={cn('py-4', isLast ? '' : 'border-b')} key={m.metricId}>
                      <div className="flex gap-3 items-start">
                        <div className="pt-0.5 shrink-0">
                          {scored ? (
                            <CircleCheckIcon className="size-5.5 text-success" aria-hidden />
                          ) : (
                            <CircleIcon className="size-5.5 text-muted-foreground/70" aria-hidden />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex gap-2 items-start justify-between mb-1.5">
                            <h6 className="text-sm font-semibold">{m.title}</h6>
                            <div className="flex gap-1 items-center shrink-0">
                              <Badge variant="outline" className="tabular-nums font-medium">
                                {metricScoreLabel(m.score)}
                              </Badge>
                              {hasImprovements ? (
                                <Tooltip>
                                  <TooltipTrigger
                                    render={
                                      <span>
                                        <Button
                                          variant="ghost"
                                          size="icon-sm"
                                          aria-label={`Ai Improve ${m.title}`}
                                          disabled={busy || !postText.trim()}
                                          onClick={() =>
                                            void handleRemediate(m.metricId, m.improvements)
                                          }
                                        >
                                          {busy ? (
                                            <div className="text-primary flex items-center justify-center w-7 h-7">
                                              <Loader size={18} />
                                            </div>
                                          ) : (
                                            <SparklesIcon className="text-primary" />
                                          )}
                                        </Button>
                                      </span>
                                    }
                                  />
                                  <TooltipContent>
                                    Rewrite Draft Using These Improvements
                                  </TooltipContent>
                                </Tooltip>
                              ) : null}
                            </div>
                          </div>
                          <p className="text-sm text-muted-foreground leading-relaxed">
                            {m.summary}
                          </p>
                          {!scored && m.naReason ? (
                            <span className="text-xs text-muted-foreground block mt-2">
                              N/A: {m.naReason}
                            </span>
                          ) : null}
                          {hasImprovements ? (
                            <div className="mt-2.5">
                              <span className="text-xs font-semibold block mb-1">Suggestions</span>
                              <ul className="flex flex-col m-0 pl-4.5">
                                {m.improvements.map((s, i) => (
                                  <li
                                    className="text-sm text-muted-foreground mb-1 leading-relaxed"
                                    key={`${m.metricId}-i-${i}`}
                                  >
                                    {s}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          ) : null}
                          {m.strengths.length > 0 ? (
                            <div className="mt-2">
                              <span className="text-xs font-semibold block mb-1">Highlights</span>
                              <ul className="flex flex-col m-0 pl-4.5">
                                {m.strengths.map((s, i) => (
                                  <li
                                    className="text-sm text-muted-foreground mb-1 leading-relaxed"
                                    key={`${m.metricId}-s-${i}`}
                                  >
                                    {s}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="pt-3 pb-1">
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => void handleScore()}
                  disabled={!postText.trim()}
                >
                  Run Again
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  );
}
