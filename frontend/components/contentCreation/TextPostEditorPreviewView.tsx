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
  Paper,
  Stack,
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
import { useAppSelector } from '@/store/hooks';
import { selectAuth } from '@/store/slices/auth/authSelectors';
import { emitToast } from '@/utils/toastEvents';

export type PreviewDevice = 'mobile' | 'tablet' | 'desktop';

export type TextPostEditorPreviewViewProps = {
  initialPostText: string;
  validation: { ok: boolean; issues: string[] };
  onBackToInputs: () => void;
};

function wrapSelection(
  textarea: HTMLTextAreaElement,
  value: string,
  before: string,
  after: string,
  setValue: (next: string) => void
) {
  const start = textarea.selectionStart;
  const end = textarea.selectionEnd;
  const sel = value.slice(start, end);
  const next = value.slice(0, start) + before + sel + after + value.slice(end);
  setValue(next);
  const innerStart = start + before.length;
  const innerEnd = innerStart + sel.length;
  requestAnimationFrame(() => {
    textarea.focus();
    if (sel.length === 0) {
      textarea.setSelectionRange(innerStart, innerStart);
    } else {
      textarea.setSelectionRange(innerStart, innerEnd);
    }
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

const PREVIEW_TRUNCATE = 320;

function previewShellWidth(device: PreviewDevice): number {
  switch (device) {
    case 'mobile':
      return 380;
    case 'tablet':
      return 640;
    default:
      return 556;
  }
}

export function TextPostEditorPreviewView({
  initialPostText,
  validation,
  onBackToInputs,
}: TextPostEditorPreviewViewProps) {
  const { user } = useAppSelector(selectAuth);
  const [postText, setPostText] = React.useState(initialPostText);
  const [device, setDevice] = React.useState<PreviewDevice>('mobile');
  const [layoutSplit, setLayoutSplit] = React.useState(true);
  const [seeMoreOpen, setSeeMoreOpen] = React.useState(false);
  const textareaRef = React.useRef<HTMLTextAreaElement | null>(null);

  const displayName =
    (typeof user?.name === 'string' && user.name.trim()) ||
    (typeof user?.firstName === 'string' && `${user.firstName} ${user?.lastName ?? ''}`.trim()) ||
    (typeof user?.email === 'string' && user.email.split('@')[0]) ||
    'Your Name';

  const previewMaxW = previewShellWidth(device);
  const previewBody = postText.trim();
  const truncated = !seeMoreOpen && previewBody.length > PREVIEW_TRUNCATE;
  const previewShown = truncated ? `${previewBody.slice(0, PREVIEW_TRUNCATE).trimEnd()}…` : previewBody;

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
        <Tooltip title="Bold (Wraps Selection)">
          <IconButton
            size="small"
            aria-label="Bold"
            onClick={() =>
              toolbarAction(() => {
                const el = textareaRef.current!;
                wrapSelection(el, postText, '**', '**', setPostText);
              })
            }
          >
            <FormatBoldIcon fontSize="small" />
          </IconButton>
        </Tooltip>
        <Tooltip title="Italic (Wraps Selection)">
          <IconButton
            size="small"
            aria-label="Italic"
            onClick={() =>
              toolbarAction(() => {
                const el = textareaRef.current!;
                wrapSelection(el, postText, '_', '_', setPostText);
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
      </Stack>

      <TextField
        multiline
        fullWidth
        value={postText}
        onChange={(e) => setPostText(e.target.value)}
        inputRef={textareaRef}
        placeholder="Write Or Refine Your LinkedIn Post…"
        variant="standard"
        InputProps={{ disableUnderline: true }}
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
        direction="row"
        alignItems="center"
        spacing={1}
        sx={{
          px: 2,
          py: 1.25,
          borderBottom: 1,
          borderColor: 'divider',
          bgcolor: (t) => alpha(t.palette.action.hover, 0.35),
        }}
      >
        <Typography variant="subtitle1" fontWeight={700}>
          Post Preview
        </Typography>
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
        <Box sx={{ width: '100%', maxWidth: previewMaxW, px: { xs: 0, sm: 1 } }}>
          <Paper
            elevation={3}
            sx={{
              borderRadius: 2,
              overflow: 'hidden',
              bgcolor: 'background.paper',
              border: 1,
              borderColor: 'divider',
            }}
          >
            <Stack direction="row" spacing={1.5} alignItems="flex-start" sx={{ p: 2 }}>
              <Avatar sx={{ width: 48, height: 48, bgcolor: 'primary.main', fontSize: '1.1rem' }}>
                {displayName.slice(0, 1).toUpperCase()}
              </Avatar>
              <Box sx={{ minWidth: 0, flex: 1 }}>
                <Stack direction="row" alignItems="center" spacing={0.5} flexWrap="wrap">
                  <Typography variant="subtitle2" fontWeight={700} sx={{ lineHeight: 1.2 }}>
                    {displayName}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'flex', alignItems: 'center', gap: 0.25 }}>
                    · 1st
                  </Typography>
                  <PublicIcon sx={{ fontSize: 14, color: 'text.secondary' }} aria-hidden />
                </Stack>
                <Typography variant="caption" color="text.secondary">
                  Now ·
                </Typography>
                <Typography
                  component="div"
                  variant="body2"
                  sx={{
                    mt: 1,
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word',
                    lineHeight: 1.5,
                    color: 'text.primary',
                  }}
                >
                  {previewShown || 'Your Post Will Appear Here.'}
                </Typography>
                {truncated ? (
                  <Button size="small" onClick={() => setSeeMoreOpen(true)} sx={{ mt: 0.5, p: 0, minWidth: 0, textTransform: 'none' }}>
                    … See More
                  </Button>
                ) : null}
                {seeMoreOpen && previewBody.length > PREVIEW_TRUNCATE ? (
                  <Button size="small" onClick={() => setSeeMoreOpen(false)} sx={{ mt: 0.5, p: 0, minWidth: 0, textTransform: 'none' }}>
                    See Less
                  </Button>
                ) : null}
              </Box>
            </Stack>
            <Divider />
            <Stack direction="row" alignItems="center" spacing={2} sx={{ px: 2, py: 1, color: 'text.secondary' }}>
              <Typography variant="caption">👍 ❤️ · 88</Typography>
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
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1, textAlign: 'center' }}>
            LinkedIn Shows Plain Text In The Feed. Formatting Shortcuts In The Editor Are For Your Draft Only.
          </Typography>
        </Box>
      </Box>
    </Paper>
  );

  if (!layoutSplit) {
    return (
      <Stack spacing={2}>
        {editorColumn}
        <Button variant="text" size="small" onClick={() => setLayoutSplit(true)} sx={{ alignSelf: 'center' }}>
          Show Post Preview
        </Button>
      </Stack>
    );
  }

  return (
    <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems="stretch">
      <Box sx={{ flex: 1, minWidth: 0 }}>{editorColumn}</Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>{previewColumn}</Box>
    </Stack>
  );
}
