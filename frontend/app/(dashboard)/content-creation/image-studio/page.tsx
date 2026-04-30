'use client';

import * as React from 'react';
import {
  AppBar,
  Box,
  Button,
  Chip,
  Divider,
  IconButton,
  InputAdornment,
  Paper,
  Slider,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Toolbar,
  Typography,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import AutoAwesomeOutlinedIcon from '@mui/icons-material/AutoAwesomeOutlined';
import SendOutlinedIcon from '@mui/icons-material/SendOutlined';
import ImageOutlinedIcon from '@mui/icons-material/ImageOutlined';
import TuneIcon from '@mui/icons-material/Tune';
import ChatBubbleOutlineIcon from '@mui/icons-material/ChatBubbleOutline';
import { useRouter } from 'next/navigation';

type LinkedInImageMode = 'landscape' | 'square' | 'portrait' | 'carousel';

const IMAGE_SPECS: Record<LinkedInImageMode, { label: string; w: number; h: number; ratio: string }> = {
  landscape: { label: 'Landscape', w: 1200, h: 627, ratio: '1.91:1' },
  square: { label: 'Square', w: 1080, h: 1080, ratio: '1:1' },
  portrait: { label: 'Portrait', w: 1080, h: 1350, ratio: '4:5' },
  carousel: { label: 'Carousel Slide', w: 1080, h: 1080, ratio: '1:1' },
};

type ChatMessage = { id: string; role: 'agent' | 'user'; text: string; ts: string };

export default function ImageStudioPage() {
  const router = useRouter();

  const [mode, setMode] = React.useState<LinkedInImageMode>('square');
  const spec = IMAGE_SPECS[mode];

  const [zoom, setZoom] = React.useState(72);
  const [bg, setBg] = React.useState<'light' | 'dark'>('light');
  const [accent, setAccent] = React.useState<'primary' | 'secondary'>('primary');

  const [messages, setMessages] = React.useState<ChatMessage[]>([
    {
      id: 'm1',
      role: 'agent',
      ts: 'Now',
      text: 'Describe The Visual You Want. You Can Also Ask Me To Match Your Post Tone And Brand Direction.',
    },
  ]);
  const [chatDraft, setChatDraft] = React.useState('');

  const handleSend = () => {
    const t = chatDraft.trim();
    if (!t) return;
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: t, ts: 'Now' }]);
    setChatDraft('');
    // UI Only: agent reply placeholder
    setTimeout(() => {
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'agent',
          ts: 'Now',
          text: 'Got It. Next, The Agentic Workflow Will Produce A Visual Brief, Layout, And Editable Canvas.',
        },
      ]);
    }, 400);
  };

  return (
    <Box sx={{ height: '100dvh', display: 'flex', flexDirection: 'column', bgcolor: 'background.default' }}>
      <AppBar position="static" elevation={0} color="transparent" sx={{ borderBottom: 1, borderColor: 'divider' }}>
        <Toolbar sx={{ minHeight: 64, gap: 1.5 }}>
          <IconButton aria-label="Back" onClick={() => router.back()}>
            <ArrowBackIcon />
          </IconButton>
          <Typography variant="h6" fontWeight={800} sx={{ flex: 1 }}>
            Image Studio
          </Typography>
          <Chip
            icon={<ImageOutlinedIcon />}
            label={`${spec.label} · ${spec.w} × ${spec.h} · ${spec.ratio}`}
            variant="outlined"
            color="primary"
          />
          <Button startIcon={<AutoAwesomeOutlinedIcon />} variant="contained" disabled>
            Start Agents
          </Button>
        </Toolbar>
      </AppBar>

      <Box
        sx={{
          flex: 1,
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: '320px 1fr 360px' },
          gap: 2,
          p: 2,
          minHeight: 0,
        }}
      >
        {/* Left: Customization Panel */}
        <Paper
          variant="outlined"
          sx={{
            borderRadius: 2,
            p: 2,
            display: 'flex',
            flexDirection: 'column',
            minHeight: 0,
          }}
        >
          <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1 }}>
            <TuneIcon sx={{ color: 'primary.main' }} />
            <Typography variant="subtitle1" fontWeight={800}>
              Customization
            </Typography>
          </Stack>
          <Divider sx={{ mb: 2 }} />

          <Typography variant="overline" color="text.secondary" sx={{ letterSpacing: 0.08 }}>
            LinkedIn Size
          </Typography>
          <ToggleButtonGroup
            exclusive
            size="small"
            value={mode}
            onChange={(_, v: LinkedInImageMode | null) => v && setMode(v)}
            sx={{ mt: 1, mb: 2, flexWrap: 'wrap' }}
          >
            <ToggleButton value="landscape">Landscape</ToggleButton>
            <ToggleButton value="square">Square</ToggleButton>
            <ToggleButton value="portrait">Portrait</ToggleButton>
            <ToggleButton value="carousel">Carousel</ToggleButton>
          </ToggleButtonGroup>

          <Typography variant="overline" color="text.secondary" sx={{ letterSpacing: 0.08 }}>
            Zoom
          </Typography>
          <Stack direction="row" alignItems="center" spacing={1} sx={{ mt: 1, mb: 2 }}>
            <Slider
              value={zoom}
              onChange={(_, v) => setZoom(v as number)}
              min={25}
              max={120}
              step={1}
              valueLabelDisplay="auto"
              aria-label="Zoom"
            />
            <Chip size="small" label={`${zoom}%`} variant="outlined" sx={{ minWidth: 66, fontVariantNumeric: 'tabular-nums' }} />
          </Stack>

          <Typography variant="overline" color="text.secondary" sx={{ letterSpacing: 0.08 }}>
            Background
          </Typography>
          <ToggleButtonGroup
            exclusive
            size="small"
            value={bg}
            onChange={(_, v: 'light' | 'dark' | null) => v && setBg(v)}
            sx={{ mt: 1, mb: 2 }}
          >
            <ToggleButton value="light">Light</ToggleButton>
            <ToggleButton value="dark">Dark</ToggleButton>
          </ToggleButtonGroup>

          <Typography variant="overline" color="text.secondary" sx={{ letterSpacing: 0.08 }}>
            Accent
          </Typography>
          <ToggleButtonGroup
            exclusive
            size="small"
            value={accent}
            onChange={(_, v: 'primary' | 'secondary' | null) => v && setAccent(v)}
            sx={{ mt: 1, mb: 2 }}
          >
            <ToggleButton value="primary">Primary</ToggleButton>
            <ToggleButton value="secondary">Secondary</ToggleButton>
          </ToggleButtonGroup>

          <Box sx={{ flex: 1 }} />
          <Typography variant="caption" color="text.secondary" sx={{ lineHeight: 1.6 }}>
            This Is The Frontend Shell For The Agentic Visual Pipeline. Next, The Agents Will Fill The Canvas With A
            Structured Layout You Can Edit Without Limits.
          </Typography>
        </Paper>

        {/* Middle: Canvas */}
        <Paper
          variant="outlined"
          sx={(theme) => ({
            borderRadius: 2,
            p: 2,
            display: 'flex',
            flexDirection: 'column',
            minHeight: 0,
            background:
              theme.palette.mode === 'dark'
                ? alpha(theme.palette.background.paper, 0.8)
                : alpha(theme.palette.background.paper, 0.95),
          })}
        >
          <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" useFlexGap gap={1}>
            <Typography variant="subtitle1" fontWeight={800}>
              Canvas
            </Typography>
            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
              <Chip size="small" label={`${spec.w} × ${spec.h}`} variant="outlined" />
              <Chip size="small" label={`Ratio ${spec.ratio}`} variant="outlined" />
            </Stack>
          </Stack>
          <Divider sx={{ my: 2 }} />

          <Box
            sx={{
              flex: 1,
              minHeight: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'auto',
              p: 2,
              borderRadius: 2,
              bgcolor: (t) => alpha(t.palette.divider, t.palette.mode === 'dark' ? 0.15 : 0.45),
            }}
          >
            <Box
              sx={(t) => ({
                width: `${spec.w}px`,
                aspectRatio: `${spec.w} / ${spec.h}`,
                transform: `scale(${zoom / 100})`,
                transformOrigin: 'top center',
                borderRadius: 3,
                border: `1px solid ${alpha(t.palette.primary.main, 0.35)}`,
                background:
                  bg === 'dark'
                    ? `linear-gradient(135deg, ${alpha(t.palette.grey[900], 0.95)} 0%, ${alpha(t.palette.grey[800], 0.9)} 100%)`
                    : `linear-gradient(135deg, ${alpha(t.palette.common.white, 0.92)} 0%, ${alpha(t.palette.grey[50], 0.98)} 100%)`,
                boxShadow: 6,
                position: 'relative',
                overflow: 'hidden',
              })}
            >
              <Box
                sx={(t) => ({
                  position: 'absolute',
                  inset: 0,
                  background:
                    accent === 'primary'
                      ? `radial-gradient(800px circle at 20% 15%, ${alpha(t.palette.primary.main, 0.22)} 0%, transparent 55%)`
                      : `radial-gradient(800px circle at 20% 15%, ${alpha(t.palette.secondary.main, 0.22)} 0%, transparent 55%)`,
                })}
              />
              <Stack
                spacing={1}
                sx={{
                  position: 'relative',
                  p: 3,
                }}
              >
                <Typography variant="h5" fontWeight={900} sx={{ letterSpacing: -0.4 }}>
                  Your Visual Canvas
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 520, lineHeight: 1.7 }}>
                  Agents Will Generate A Layout Model And Fill This Canvas With Editable Cards, Typography, Colors, And
                  Assets.
                </Typography>
                <Box sx={{ mt: 2, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2 }}>
                  {Array.from({ length: 4 }).map((_, i) => (
                    <Paper
                      key={i}
                      variant="outlined"
                      sx={(t) => ({
                        p: 2,
                        borderRadius: 2,
                        borderColor: alpha(t.palette.primary.main, 0.18),
                        bgcolor: alpha(t.palette.background.paper, t.palette.mode === 'dark' ? 0.65 : 0.75),
                      })}
                    >
                      <Typography fontWeight={800}>Card {i + 1}</Typography>
                      <Typography variant="caption" color="text.secondary">
                        Placeholder Content
                      </Typography>
                    </Paper>
                  ))}
                </Box>
              </Stack>
            </Box>
          </Box>
        </Paper>

        {/* Right: Agentic Workflow + Chat */}
        <Paper
          variant="outlined"
          sx={(theme) => ({
            borderRadius: 2,
            p: 2,
            display: 'flex',
            flexDirection: 'column',
            minHeight: 0,
            borderColor: alpha(theme.palette.primary.main, 0.35),
            background: alpha(theme.palette.primary.main, theme.palette.mode === 'dark' ? 0.08 : 0.05),
          })}
        >
          <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1 }}>
            <ChatBubbleOutlineIcon sx={{ color: 'primary.main' }} />
            <Typography variant="subtitle1" fontWeight={800} sx={{ flex: 1 }}>
              Agentic Workflow
            </Typography>
            <Chip size="small" color="primary" variant="outlined" label="Streaming UI" />
          </Stack>
          <Divider sx={{ mb: 2 }} />

          <Stack spacing={1.25} sx={{ mb: 2 }}>
            {[
              'Context Agent',
              'Visual Strategist',
              'Template Designer',
              'Grid Layout Agent',
              'Card Content Agent',
              'Layout Assembler',
            ].map((label, idx) => (
              <Stack
                key={label}
                direction="row"
                alignItems="center"
                spacing={1}
                sx={{
                  borderRadius: 2,
                  px: 1.25,
                  py: 1,
                  border: 1,
                  borderColor: (t) => alpha(t.palette.primary.main, 0.18),
                  bgcolor: idx === 0 ? (t) => alpha(t.palette.primary.main, t.palette.mode === 'dark' ? 0.18 : 0.12) : 'transparent',
                }}
              >
                <Box
                  sx={(t) => ({
                    width: 10,
                    height: 10,
                    borderRadius: '50%',
                    bgcolor: idx === 0 ? 'primary.main' : alpha(t.palette.primary.main, 0.25),
                  })}
                />
                <Typography fontWeight={800} sx={{ color: 'primary.main' }}>
                  {label}
                </Typography>
                <Box sx={{ flex: 1 }} />
                <Chip size="small" label={idx === 0 ? 'Active' : 'Waiting'} variant={idx === 0 ? 'filled' : 'outlined'} color="primary" />
              </Stack>
            ))}
          </Stack>

          <Typography variant="overline" sx={{ color: 'primary.main', letterSpacing: 0.08, fontWeight: 800 }}>
            Chat
          </Typography>
          <Box
            sx={{
              flex: 1,
              minHeight: 0,
              overflow: 'auto',
              mt: 1,
              pr: 0.5,
            }}
          >
            <Stack spacing={1.25}>
              {messages.map((m) => (
                <Box
                  key={m.id}
                  sx={(t) => ({
                    p: 1.25,
                    borderRadius: 2,
                    border: 1,
                    borderColor: alpha(t.palette.primary.main, 0.16),
                    bgcolor:
                      m.role === 'user'
                        ? alpha(t.palette.primary.main, t.palette.mode === 'dark' ? 0.22 : 0.14)
                        : alpha(t.palette.background.paper, t.palette.mode === 'dark' ? 0.55 : 0.85),
                  })}
                >
                  <Stack direction="row" spacing={1} alignItems="baseline">
                    <Typography variant="caption" fontWeight={900} sx={{ color: 'primary.main' }}>
                      {m.role === 'user' ? 'You' : 'Agent'}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {m.ts}
                    </Typography>
                  </Stack>
                  <Typography variant="body2" sx={{ mt: 0.5, lineHeight: 1.65 }}>
                    {m.text}
                  </Typography>
                </Box>
              ))}
            </Stack>
          </Box>

          <Box sx={{ mt: 1.5 }}>
            <TextField
              value={chatDraft}
              onChange={(e) => setChatDraft(e.target.value)}
              placeholder="Message The Agents…"
              size="small"
              fullWidth
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <AutoAwesomeOutlinedIcon fontSize="small" />
                  </InputAdornment>
                ),
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton aria-label="Send" onClick={handleSend} edge="end">
                      <SendOutlinedIcon />
                    </IconButton>
                  </InputAdornment>
                ),
              }}
            />
            <Stack direction="row" justifyContent="space-between" sx={{ mt: 1 }}>
              <Typography variant="caption" color="text.secondary">
                UI Only. Backend Agentic Streaming Will Plug In Next.
              </Typography>
              <Button size="small" variant="text" onClick={() => setMessages((prev) => prev.slice(0, 1))}>
                Clear
              </Button>
            </Stack>
          </Box>
        </Paper>
      </Box>
    </Box>
  );
}

