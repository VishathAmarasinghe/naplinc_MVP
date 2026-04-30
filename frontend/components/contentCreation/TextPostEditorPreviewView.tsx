'use client';

import * as React from 'react';
import {
  Alert,
  Avatar,
  Box,
  Button,
  Chip,
  Divider,
  IconButton,
  Dialog,
  DialogContent,
  DialogTitle,
  Paper,
  Stack,
  Tab,
  Tabs,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import FormatBoldIcon from '@mui/icons-material/FormatBold';
import FormatItalicIcon from '@mui/icons-material/FormatItalic';
import FormatListBulletedIcon from '@mui/icons-material/FormatListBulleted';
import FormatListNumberedIcon from '@mui/icons-material/FormatListNumbered';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import PhoneIphoneIcon from '@mui/icons-material/PhoneIphone';
import TabletMacIcon from '@mui/icons-material/TabletMac';
import DesktopWindowsIcon from '@mui/icons-material/DesktopWindows';
import ViewColumnIcon from '@mui/icons-material/ViewColumn';
import ViewStreamIcon from '@mui/icons-material/ViewStream';
import PublicIcon from '@mui/icons-material/Public';
import ThumbUpOutlinedIcon from '@mui/icons-material/ThumbUpOutlined';
import ChatBubbleOutlineIcon from '@mui/icons-material/ChatBubbleOutline';
import RepeatOutlinedIcon from '@mui/icons-material/RepeatOutlined';
import SendOutlinedIcon from '@mui/icons-material/SendOutlined';
import ImageOutlinedIcon from '@mui/icons-material/ImageOutlined';
import CloseIcon from '@mui/icons-material/Close';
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

export type { PreviewDevice };

export type TextPostEditorPreviewViewProps = {
  initialPostText: string;
  validation: { ok: boolean; issues: string[] };
  onBackToInputs: () => void;
};

function replaceSelectionWithMapped(
  textarea: HTMLTextAreaElement,
  value: string,
  mapFn: (s: string) => string,
  setValue: (next: string) => void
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

function insertAtCursor(textarea: HTMLTextAreaElement, value: string, insert: string, setValue: (next: string) => void) {
  const start = textarea.selectionStart;
  const next = value.slice(0, start) + insert + value.slice(start);
  setValue(next);
  const caret = start + insert.length;
  requestAnimationFrame(() => {
    textarea.focus();
    textarea.setSelectionRange(caret, caret);
  });
}

export function TextPostEditorPreviewView({
  initialPostText,
  validation,
  onBackToInputs,
}: TextPostEditorPreviewViewProps) {
  const { user } = useAppSelector(selectAuth);
  const router = useRouter();
  const studioUrl = (process.env.NEXT_PUBLIC_STUDIO_URL || '').trim();
  const [postText, setPostText] = React.useState(initialPostText.slice(0, LINKEDIN_POST_CHAR_MAX));
  const [device, setDevice] = React.useState<PreviewDevice>('mobile');
  const [layoutSplit, setLayoutSplit] = React.useState(true);
  const [seeMoreOpen, setSeeMoreOpen] = React.useState(false);
  const textareaRef = React.useRef<HTMLTextAreaElement | null>(null);
  const [addImageOpen, setAddImageOpen] = React.useState(false);
  const [addImageTab, setAddImageTab] = React.useState<'ai' | 'upload' | 'unsplash' | 'embed'>('ai');

  React.useEffect(() => {
    setSeeMoreOpen(false);
  }, [device]);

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
    <Dialog
      open={addImageOpen}
      onClose={() => setAddImageOpen(false)}
      fullWidth
      maxWidth="md"
      aria-labelledby="add-image-dialog-title"
    >
      <DialogTitle id="add-image-dialog-title" sx={{ pr: 6 }}>
        Add Image
        <IconButton
          aria-label="Close Add Image Dialog"
          onClick={() => setAddImageOpen(false)}
          sx={{ position: 'absolute', right: 8, top: 8 }}
        >
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers>
        <Tabs
          value={addImageTab}
          onChange={(_, v) => setAddImageTab(v)}
          aria-label="Add Image Tabs"
          sx={{ mb: 2 }}
        >
          <Tab value="ai" label="AI" />
          <Tab value="upload" label="Upload Image" />
          <Tab value="unsplash" label="Search Unsplash" />
          <Tab value="embed" label="Embed Link" />
        </Tabs>

        {addImageTab === 'ai' ? (
          <Stack spacing={2}>
            <Typography variant="h6" fontWeight={800}>
              Generate Images With AI Agents
            </Typography>
            
            <Box
              component="img"
              src="/AI_image_generation.png"
              alt="AI Image Generation"
              sx={{
                width: '100%',
                maxHeight: 200,
                objectFit: 'contain',
                borderRadius: 2,
                // border: 1,
                borderColor: 'divider',
                // bgcolor: (t) => alpha(t.palette.action.hover, 0.25),
              }}
            />
            <Typography textAlign="center" variant="body2" color="text.secondary" sx={{ lineHeight: 1.7 }}>
              Our Advanced Agents Will Generate A Scroll-Stopping Visual (Grid Or Carousel-Style) That Matches Your Post,
              Tone, And Brand Direction. You Will Have Full Control To Edit Every Card, Text, Color, And Layout Before You
              Export.
            </Typography>
            <Stack direction="row" justifyContent="center">
              <Button
                variant="contained"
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
            </Stack>
            <Alert severity="info">
              Image Generation Is Coming Next. This Dialog Prepares The UI Flow For The Full Agentic Pipeline.
            </Alert>
          </Stack>
        ) : null}

        {addImageTab === 'upload' ? (
          <Stack spacing={1}>
            <Typography variant="h6" fontWeight={800}>
              Upload Image
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Upload Support Will Be Added Here.
            </Typography>
          </Stack>
        ) : null}

        {addImageTab === 'unsplash' ? (
          <Stack spacing={1}>
            <Typography variant="h6" fontWeight={800}>
              Search Unsplash
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Unsplash Search Will Be Added Here.
            </Typography>
          </Stack>
        ) : null}

        {addImageTab === 'embed' ? (
          <Stack spacing={1}>
            <Typography variant="h6" fontWeight={800}>
              Embed Link
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Link Embeds Will Be Added Here.
            </Typography>
          </Stack>
        ) : null}
      </DialogContent>
    </Dialog>
  );

  const editorColumn = (
    <Paper
      variant="outlined"
      sx={{
        borderRadius: 2,
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        minHeight: 420,
        flex: layoutSplit ? 1 : undefined,
        width: layoutSplit ? undefined : '100%',
      }}
    >
      <Stack
        direction="row"
        alignItems="center"
        spacing={1}
        flexWrap="wrap"
        useFlexGap
        sx={{
          px: 2,
          py: 1.25,
          borderBottom: 1,
          borderColor: 'divider',
          bgcolor: (t) => alpha(t.palette.action.hover, 0.35),
        }}
      >
        <Typography variant="subtitle1" fontWeight={700}>
          Write Post
        </Typography>
        <Chip size="small" label="Draft" variant="outlined" />
        <Chip
          size="small"
          variant="outlined"
          color={atOrOverLimit ? 'warning' : 'default'}
          label={`${charCount.toLocaleString()} / ${LINKEDIN_POST_CHAR_MAX.toLocaleString()}`}
          sx={{ fontVariantNumeric: 'tabular-nums' }}
        />
        <Box sx={{ flex: 1 }} />
        <Tooltip title="Coming Soon">
          <span>
            <Button size="small" variant="outlined" disabled>
              Check Score
            </Button>
          </span>
        </Tooltip>
        <ToggleButtonGroup
          size="small"
          exclusive
          value={layoutSplit ? 'split' : 'editor'}
          onChange={(_, v) => {
            if (v != null) setLayoutSplit(v === 'split');
          }}
        >
          <ToggleButton value="split" aria-label="Split View">
            <ViewColumnIcon fontSize="small" />
          </ToggleButton>
          <ToggleButton value="editor" aria-label="Editor Only">
            <ViewStreamIcon fontSize="small" />
          </ToggleButton>
        </ToggleButtonGroup>
      </Stack>

      <Stack direction="row" spacing={0.5} sx={{ px: 1, py: 0.75, borderBottom: 1, borderColor: 'divider', flexWrap: 'wrap' }}>
        <Tooltip title="Bold (Unicode For LinkedIn — Select Text)">
          <IconButton
            size="small"
            aria-label="Bold Unicode"
            onClick={() =>
              toolbarAction(() => {
                const el = textareaRef.current!;
                replaceSelectionWithMapped(el, postText, toLinkedInBoldUnicode, setPostText);
              })
            }
          >
            <FormatBoldIcon fontSize="small" />
          </IconButton>
        </Tooltip>
        <Tooltip title="Italic (Unicode For LinkedIn — Select Text)">
          <IconButton
            size="small"
            aria-label="Italic Unicode"
            onClick={() =>
              toolbarAction(() => {
                const el = textareaRef.current!;
                replaceSelectionWithMapped(el, postText, toLinkedInItalicUnicode, setPostText);
              })
            }
          >
            <FormatItalicIcon fontSize="small" />
          </IconButton>
        </Tooltip>
        <Tooltip title="Bullet Line">
          <IconButton
            size="small"
            aria-label="Bullet List"
            onClick={() =>
              toolbarAction(() => {
                const el = textareaRef.current!;
                insertAtCursor(el, postText, '\n• ', setPostText);
              })
            }
          >
            <FormatListBulletedIcon fontSize="small" />
          </IconButton>
        </Tooltip>
        <Tooltip title="Numbered Line">
          <IconButton
            size="small"
            aria-label="Numbered List"
            onClick={() =>
              toolbarAction(() => {
                const el = textareaRef.current!;
                insertAtCursor(el, postText, '\n1. ', setPostText);
              })
            }
          >
            <FormatListNumberedIcon fontSize="small" />
          </IconButton>
        </Tooltip>
        <Box sx={{ flex: 1 }} />
        <Tooltip title="Copy Post">
          <IconButton size="small" aria-label="Copy" onClick={() => void handleCopy()} disabled={!postText.trim()}>
            <ContentCopyIcon fontSize="small" />
          </IconButton>
        </Tooltip>
        <Tooltip title="Add Image">
          <IconButton
            size="small"
            aria-label="Add Image"
            onClick={() => {
              setAddImageTab('ai');
              setAddImageOpen(true);
            }}
          >
            <ImageOutlinedIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      </Stack>

      <Typography variant="caption" color="text.secondary" sx={{ px: 2, pt: 1 }}>
        LinkedIn Allows Up To {LINKEDIN_POST_CHAR_MAX.toLocaleString()} Characters. Bold And Italic Use Unicode When You Select Text And Use The Toolbar.
      </Typography>

      <TextField
        multiline
        fullWidth
        value={postText}
        onChange={(e) => setPostText(e.target.value.slice(0, LINKEDIN_POST_CHAR_MAX))}
        inputRef={textareaRef}
        placeholder="Write Or Refine Your LinkedIn Post…"
        variant="standard"
        InputProps={{ disableUnderline: true }}
        inputProps={{ maxLength: LINKEDIN_POST_CHAR_MAX }}
        sx={{
          flex: 1,
          px: 2,
          py: 1.5,
          '& .MuiInputBase-root': { alignItems: 'stretch', height: '100%' },
          '& textarea': { fontFamily: 'inherit', lineHeight: 1.6, fontSize: '1rem', minHeight: 280 },
        }}
      />

      {!validation.ok && (validation.issues?.length ?? 0) > 0 ? (
        <Alert severity="warning" sx={{ mx: 2, mb: 1 }}>
          {(validation.issues ?? []).map((issue) => (
            <Typography key={issue} component="div" variant="body2">
              {issue}
            </Typography>
          ))}
        </Alert>
      ) : null}

      <Divider />
      <Stack direction="row" justifyContent="flex-end" spacing={1} sx={{ px: 2, py: 1.5 }}>
        <Button variant="outlined" size="small" onClick={onBackToInputs}>
          Edit Inputs Again
        </Button>
        <Button startIcon={<ContentCopyIcon />} variant="contained" size="small" onClick={() => void handleCopy()} disabled={!postText.trim()}>
          Copy Text
        </Button>
      </Stack>
    </Paper>
  );

  const previewColumn = (
    <Paper
      variant="outlined"
      sx={{
        borderRadius: 2,
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        flex: layoutSplit ? 1 : undefined,
        width: layoutSplit ? undefined : '100%',
        minHeight: 420,
      }}
    >
      <Stack
        spacing={1}
        sx={{
          px: 2,
          py: 1.25,
          borderBottom: 1,
          borderColor: 'divider',
          bgcolor: (t) => alpha(t.palette.action.hover, 0.35),
        }}
      >
        <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap" useFlexGap>
          <Typography variant="subtitle1" fontWeight={700}>
            Post Preview
          </Typography>
          <Chip size="small" variant="outlined" label={`Frame ${previewFramePx}px`} sx={{ fontVariantNumeric: 'tabular-nums' }} />
          <Box sx={{ flex: 1 }} />
          <ToggleButtonGroup
            exclusive
            size="small"
            value={device}
            onChange={(_, v: PreviewDevice | null) => v && setDevice(v)}
            aria-label="Preview Device"
          >
            <ToggleButton value="mobile" aria-label="Mobile">
              <PhoneIphoneIcon fontSize="small" />
            </ToggleButton>
            <ToggleButton value="tablet" aria-label="Tablet">
              <TabletMacIcon fontSize="small" />
            </ToggleButton>
            <ToggleButton value="desktop" aria-label="Desktop">
              <DesktopWindowsIcon fontSize="small" />
            </ToggleButton>
          </ToggleButtonGroup>
          <Tooltip title="Coming Soon">
            <span>
              <Button size="small" variant="outlined" disabled>
                Feedback
              </Button>
            </span>
          </Tooltip>
        </Stack>
      </Stack>

      <Box
        sx={{
          flex: 1,
          overflow: 'auto',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'flex-start',
          py: 2,
          px: 1,
          bgcolor: (t) => alpha(t.palette.divider, t.palette.mode === 'dark' ? 0.15 : 0.5),
        }}
      >
        <Box
          sx={{
            width: previewFramePx,
            maxWidth: '100%',
            mx: 'auto',
            px: device === 'mobile' ? 0.5 : 0,
            boxSizing: 'border-box',
          }}
        >
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.75, textAlign: 'center' }}>
            {device === 'mobile' && `Mobile · ~${seeMoreChars} Characters Before "See More"`}
            {device === 'tablet' && `Tablet · ~${seeMoreChars} Characters Before "See More" (Estimate)`}
            {device === 'desktop' && `Desktop Feed Column · ~${seeMoreChars} Characters Before "See More"`}
          </Typography>
          <Paper
            elevation={3}
            sx={{
              borderRadius: 2,
              overflow: 'hidden',
              bgcolor: 'background.paper',
              border: 1,
              borderColor: 'divider',
              width: '100%',
            }}
          >
            <Stack spacing={1} sx={{ p: 2 }}>
              <Stack direction="row" spacing={1.5} alignItems="flex-start">
                <Avatar sx={{ width: 48, height: 48, bgcolor: 'primary.main', fontSize: '1.1rem' }}>
                  {displayName.slice(0, 1).toUpperCase()}
                </Avatar>
                <Box sx={{ minWidth: 0, flex: 1 }}>
                  <Stack direction="row" alignItems="center" spacing={0.5} flexWrap="wrap">
                    <Typography variant="subtitle2" fontWeight={700} sx={{ lineHeight: 1.2 }}>
                      {displayName}
                    </Typography>
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      sx={{ display: 'flex', alignItems: 'center', gap: 0.25 }}
                    >
                      · 1st
                    </Typography>
                    <PublicIcon sx={{ fontSize: 14, color: 'text.secondary' }} aria-hidden />
                  </Stack>
                  <Typography variant="caption" color="text.secondary">
                    Now ·
                  </Typography>
                </Box>
              </Stack>

              <Typography
                component="div"
                variant="body2"
                sx={{
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                  lineHeight: 1.5,
                  color: 'text.primary',
                }}
              >
                {previewShown || 'Your Post Will Appear Here.'}
              </Typography>

              {truncated ? (
                <Button
                  size="small"
                  onClick={() => setSeeMoreOpen(true)}
                  sx={{ mt: -0.25, p: 0, minWidth: 0, textTransform: 'none', alignSelf: 'flex-start' }}
                >
                  … See More
                </Button>
              ) : null}
              {seeMoreOpen && previewBody.length > seeMoreChars ? (
                <Button
                  size="small"
                  onClick={() => setSeeMoreOpen(false)}
                  sx={{ mt: -0.25, p: 0, minWidth: 0, textTransform: 'none', alignSelf: 'flex-start' }}
                >
                  See Less
                </Button>
              ) : null}
            </Stack>
            <Divider />
            <Stack direction="row" alignItems="center" spacing={2} sx={{ px: 2, py: 1, color: 'text.secondary' }}>
              <Stack direction="row" alignItems="center" spacing={0.75}>
                <Box
                  component="img"
                  src="/post-reactions.svg"
                  alt="Reactions"
                  sx={{ height: 18, width: 'auto', display: 'block' }}
                />
                <Typography variant="caption">88</Typography>
              </Stack>
              <Typography variant="caption">4 Comments</Typography>
              <Typography variant="caption">1 Repost</Typography>
            </Stack>
            <Divider />
            <Stack direction="row" justifyContent="space-around" sx={{ py: 1, color: 'text.secondary' }}>
              <Stack alignItems="center" spacing={0.25} sx={{ flex: 1 }}>
                <ThumbUpOutlinedIcon sx={{ fontSize: 20 }} />
                <Typography variant="caption">Like</Typography>
              </Stack>
              <Stack alignItems="center" spacing={0.25} sx={{ flex: 1 }}>
                <ChatBubbleOutlineIcon sx={{ fontSize: 20 }} />
                <Typography variant="caption">Comment</Typography>
              </Stack>
              <Stack alignItems="center" spacing={0.25} sx={{ flex: 1 }}>
                <RepeatOutlinedIcon sx={{ fontSize: 20 }} />
                <Typography variant="caption">Repost</Typography>
              </Stack>
              <Stack alignItems="center" spacing={0.25} sx={{ flex: 1 }}>
                <SendOutlinedIcon sx={{ fontSize: 20 }} />
                <Typography variant="caption">Send</Typography>
              </Stack>
            </Stack>
          </Paper>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.25, textAlign: 'center', lineHeight: 1.5 }}>
            Preview Widths Match Typical Feed Columns ({PREVIEW_FRAME_WIDTH_MOBILE_PX} / {PREVIEW_FRAME_WIDTH_TABLET_PX} /{' '}
            {PREVIEW_FRAME_WIDTH_DESKTOP_PX} px). Post Limit {LINKEDIN_POST_CHAR_MAX.toLocaleString()} Characters; See More Cutoffs ~
            {getSeeMoreCharCutoff('mobile')} / {getSeeMoreCharCutoff('tablet')} / {getSeeMoreCharCutoff('desktop')} (Approximate).
          </Typography>
        </Box>
      </Box>
    </Paper>
  );

  if (!layoutSplit) {
    return (
      <Stack spacing={2}>
        {addImageDialog}
        {editorColumn}
        <Button variant="text" size="small" onClick={() => setLayoutSplit(true)} sx={{ alignSelf: 'center' }}>
          Show Post Preview
        </Button>
      </Stack>
    );
  }

  return (
    <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems="stretch">
      {addImageDialog}
      <Box sx={{ flex: 1, minWidth: 0 }}>{editorColumn}</Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>{previewColumn}</Box>
    </Stack>
  );
}
