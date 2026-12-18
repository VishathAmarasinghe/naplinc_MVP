'use client';

import * as React from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Divider,
  IconButton,
  LinearProgress,
  Popover,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import AutoAwesomeOutlinedIcon from '@mui/icons-material/AutoAwesomeOutlined';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked';
import ThumbUpOutlinedIcon from '@mui/icons-material/ThumbUpOutlined';
import { Loader } from '@/components/ai';
import { postGenerationService } from '@/services/postGenerationService';
import type { PostQualityReviewDTO } from '@/services/postGenerationTypes';
import { APIService } from '@/services/api';
import { emitToast } from '@/utils/toastEvents';
import { sha256HexUtf8 } from '@/lib/postQualityHash';

export type PostQualityScorePopoverProps = {
  anchorEl: HTMLElement | null;
  onClose: () => void;
  workspaceId: string;
  runId: string;
  postText: string;
  initialQualityReview?: PostQualityReviewDTO | null;
  onReplacePostText: (next: string) => void;
  /** Fires after a successful score run so the trigger button can show the latest overall score. */
  onReviewSaved?: (review: PostQualityReviewDTO) => void;
};

const POPOVER_WIDTH = { xs: 'min(100vw - 24px, 440px)', sm: 452 };
const POPOVER_MAX_HEIGHT = 'min(82vh, 640px)';
/** Scroll region leaves comfortable reading length without endless panels. */
const BODY_SCROLL_MAX = 'calc(min(82vh, 640px) - 52px)';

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
  workspaceId,
  runId,
  postText,
  initialQualityReview,
  onReplacePostText,
  onReviewSaved,
}: PostQualityScorePopoverProps) {
  const [review, setReview] = React.useState<PostQualityReviewDTO | null>(initialQualityReview ?? null);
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

  const stale = Boolean(review && currentHash && review.postTextSha256 && currentHash !== review.postTextSha256);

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
      const next = await postGenerationService.scoreQualityReview(workspaceId, runId, postText, ac.signal);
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
      const out = await postGenerationService.remediateQualityReview(
        workspaceId,
        runId,
        { postText, metricId, improvements },
        ac.signal
      );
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
      anchorEl={anchorEl}
      onClose={handleClose}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
      transformOrigin={{ vertical: 'top', horizontal: 'left' }}
      slotProps={{
        paper: {
          sx: {
            width: POPOVER_WIDTH,
            maxHeight: POPOVER_MAX_HEIGHT,
            display: 'flex',
            flexDirection: 'column',
            borderRadius: 2,
            overflow: 'hidden',
            border: 1,
            borderColor: 'divider',
            boxShadow: (t) => (t.palette.mode === 'dark' ? 8 : 4),
          },
        },
      }}
    >
      <Box
        sx={{
          px: 2,
          py: 1.25,
          borderBottom: 1,
          borderColor: 'divider',
          flexShrink: 0,
        }}
      >
        <Typography variant="subtitle2" fontWeight={700} sx={{ letterSpacing: '-0.02em' }}>
          LinkedIn Post Quality
        </Typography>
      </Box>

      <Box sx={{ flex: 1, minHeight: 0, overflow: 'auto', maxHeight: BODY_SCROLL_MAX, px: 2.25, py: 2 }}>
        {loading ? (
          <Stack spacing={2} alignItems="center" sx={{ py: 4 }}>
            <Box sx={{ color: 'primary.main', display: 'flex', justifyContent: 'center' }}>
              <Loader size={22} />
            </Box>
            <Typography variant="body2" color="text.secondary" textAlign="center">
              Scoring Your Post…
            </Typography>
            <Button size="small" variant="text" color="inherit" onClick={handleCancel}>
              Cancel
            </Button>
          </Stack>
        ) : null}

        {!loading && error ? (
          <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
            {error}
          </Alert>
        ) : null}

        {!loading && !review ? (
          <Stack spacing={2} sx={{ py: 1 }}>
            <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.65 }}>
              Run A Structured Review Across Ten Dimensions. Feedback Is Grounded In Your Current Draft.
            </Typography>
            <Button variant="contained" size="medium" onClick={() => void handleScore()} disabled={!postText.trim()}>
              Run Quality Review
            </Button>
          </Stack>
        ) : null}

        {!loading && review && verdict ? (
          <Stack spacing={0}>
            {stale ? (
              <Alert severity="warning" variant="outlined" sx={{ py: 0.5, mb: 2 }}>
                This Score Reflects An Earlier Draft. Run The Review Again To Refresh.
              </Alert>
            ) : null}

            <Box sx={{ pb: 2 }}>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, letterSpacing: '0.04em', textTransform: 'uppercase' }}>
                Overall Score
              </Typography>
              <Stack direction="row" alignItems="baseline" spacing={0.5} sx={{ mt: 0.75, mb: 1.25 }}>
                <Typography component="span" sx={{ fontSize: '2.125rem', fontWeight: 800, lineHeight: 1, letterSpacing: '-0.03em' }}>
                  {displayWhole % 1 === 0 ? String(Math.round(displayWhole)) : displayWhole.toFixed(1)}
                </Typography>
                <Typography component="span" variant="body2" color="text.secondary" sx={{ fontWeight: 600 }}>
                  /10
                </Typography>
              </Stack>
              <LinearProgress
                variant="determinate"
                value={progressPct}
                sx={{
                  height: 8,
                  borderRadius: 999,
                  bgcolor: (t) => (t.palette.mode === 'dark' ? 'action.hover' : 'grey.200'),
                  '& .MuiLinearProgress-bar': {
                    borderRadius: 999,
                    background: (t) =>
                      `linear-gradient(90deg, ${t.palette.warning.light} 0%, ${t.palette.warning.main} 100%)`,
                  },
                }}
              />
              <Stack direction="row" spacing={1} alignItems="flex-start" sx={{ mt: 2 }}>
                <ThumbUpOutlinedIcon sx={{ fontSize: 22, color: 'text.secondary', mt: 0.15 }} />
                <Box>
                  <Typography variant="subtitle2" fontWeight={700} sx={{ letterSpacing: '-0.01em' }}>
                    {verdict.title}
                  </Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 0.35, lineHeight: 1.55 }}>
                    {verdict.subtitle}
                  </Typography>
                </Box>
              </Stack>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1.75, lineHeight: 1.62 }}>
                {review.overallSummary}
              </Typography>
            </Box>

            <Divider sx={{ my: 0.5 }} />

            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, letterSpacing: '0.04em', textTransform: 'uppercase', pt: 2, pb: 1.5 }}>
              Criteria Breakdown
            </Typography>

            <Stack spacing={0} sx={{ pb: 1 }}>
              {review.metrics.map((m, idx) => {
                const hasImprovements = m.improvements.length > 0;
                const busy = remediatingId === m.metricId;
                const scored = m.score !== null;
                const isLast = idx === review.metrics.length - 1;

                return (
                  <Box
                    key={m.metricId}
                    sx={{
                      py: 2,
                      ...(isLast
                        ? {}
                        : {
                            borderBottom: 1,
                            borderColor: 'divider',
                          }),
                    }}
                  >
                    <Stack direction="row" alignItems="flex-start" spacing={1.5}>
                      <Box sx={{ pt: 0.35, flexShrink: 0 }}>
                        {scored ? (
                          <CheckCircleIcon sx={{ fontSize: 22, color: 'success.main' }} aria-hidden />
                        ) : (
                          <RadioButtonUncheckedIcon sx={{ fontSize: 22, color: 'text.disabled' }} aria-hidden />
                        )}
                      </Box>
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Stack
                          direction="row"
                          alignItems="flex-start"
                          justifyContent="space-between"
                          spacing={1}
                          sx={{ mb: 0.75 }}
                        >
                          <Typography variant="subtitle2" fontWeight={700} sx={{ letterSpacing: '-0.01em', lineHeight: 1.35 }}>
                            {m.title}
                          </Typography>
                          <Stack direction="row" alignItems="center" spacing={0.5} flexShrink={0}>
                            <Chip
                              size="small"
                              variant="outlined"
                              label={metricScoreLabel(m.score)}
                              sx={{
                                height: 24,
                                fontVariantNumeric: 'tabular-nums',
                                fontWeight: 600,
                                '& .MuiChip-label': { px: 1 },
                              }}
                            />
                            {hasImprovements ? (
                              <Tooltip title="Rewrite Draft Using These Improvements">
                                <span>
                                  <IconButton
                                    size="small"
                                    aria-label={`Ai Improve ${m.title}`}
                                    disabled={busy || !postText.trim()}
                                    onClick={() => void handleRemediate(m.metricId, m.improvements)}
                                  >
                                    {busy ? (
                                      <Box
                                        sx={{
                                          color: 'primary.main',
                                          display: 'flex',
                                          alignItems: 'center',
                                          justifyContent: 'center',
                                          width: 28,
                                          height: 28,
                                        }}
                                      >
                                        <Loader size={18} />
                                      </Box>
                                    ) : (
                                      <AutoAwesomeOutlinedIcon fontSize="small" color="primary" />
                                    )}
                                  </IconButton>
                                </span>
                              </Tooltip>
                            ) : null}
                          </Stack>
                        </Stack>
                        <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.62 }}>
                          {m.summary}
                        </Typography>
                        {!scored && m.naReason ? (
                          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                            N/A: {m.naReason}
                          </Typography>
                        ) : null}
                        {hasImprovements ? (
                          <Box sx={{ mt: 1.25 }}>
                            <Typography variant="caption" fontWeight={700}  sx={{ display: 'block', mb: 0.5 }}>
                              Suggestions
                            </Typography>
                            <Stack component="ul" sx={{ m: 0, pl: 2.25 }}>
                              {m.improvements.map((s, i) => (
                                <Typography
                                  key={`${m.metricId}-i-${i}`}
                                  component="li"
                                  variant="body2"
                                  color="text.secondary"
                                  sx={{ mb: 0.5, lineHeight: 1.55 }}
                                >
                                  {s}
                                </Typography>
                              ))}
                            </Stack>
                          </Box>
                        ) : null}
                        {m.strengths.length > 0 ? (
                          <Box sx={{ mt: 1 }}>
                            <Typography variant="caption" fontWeight={700} sx={{ display: 'block', mb: 0.5 }}>
                              Highlights
                            </Typography>
                            <Stack component="ul" sx={{ m: 0, pl: 2.25 }}>
                              {m.strengths.map((s, i) => (
                                <Typography
                                  key={`${m.metricId}-s-${i}`}
                                  component="li"
                                  variant="body2"
                                  color="text.secondary"
                                  sx={{ mb: 0.5, lineHeight: 1.55 }}
                                >
                                  {s}
                                </Typography>
                              ))}
                            </Stack>
                          </Box>
                        ) : null}
                      </Box>
                    </Stack>
                  </Box>
                );
              })}
            </Stack>

            <Box sx={{ pt: 1.5, pb: 0.5 }}>
              <Button fullWidth variant="outlined" size="medium" onClick={() => void handleScore()} disabled={!postText.trim()}>
                Run Again
              </Button>
            </Box>
          </Stack>
        ) : null}
      </Box>
    </Popover>
  );
}
