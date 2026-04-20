'use client';

import * as React from 'react';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  Button,
  Chip,
  Divider,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  type SelectChangeEvent,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import AutoAwesomeOutlinedIcon from '@mui/icons-material/AutoAwesomeOutlined';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { useAppSelector } from '@/store/hooks';
import { selectAuth } from '@/store/slices/auth/authSelectors';
import type { TextPostGenerationPayload } from '@/services/postGenerationTypes';
import { emitToast } from '@/utils/toastEvents';
import {
  CONTENT_STYLE_OPTIONS,
  EMOJI_POLICY_OPTIONS,
  GOAL_OPTIONS,
  HASHTAG_POLICY_OPTIONS,
  LENGTH_OPTIONS,
  TONE_OF_VOICE_OPTIONS,
} from './textPostConstants';
import { TextPostAgentPipelineView } from './TextPostAgentPipelineView';

function linesToList(raw: string): string[] | undefined {
  const lines = raw
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  return lines.length ? lines : undefined;
}

type UiPhase = 'form' | 'agents';

export function TextPostGenerationView() {
  const { user } = useAppSelector(selectAuth);
  const workspaceId = user?.activeWorkspaceId as string | undefined;

  const [phase, setPhase] = React.useState<UiPhase>('form');
  const [streamKey, setStreamKey] = React.useState(0);
  const [agentPayload, setAgentPayload] = React.useState<TextPostGenerationPayload | null>(null);

  const [topic, setTopic] = React.useState('');
  const [tone, setTone] = React.useState(TONE_OF_VOICE_OPTIONS[1]?.value ?? 'professional');
  const [contentStyle, setContentStyle] = React.useState(CONTENT_STYLE_OPTIONS[0]?.value ?? 'hook_insight_cta');
  const [audience, setAudience] = React.useState('');
  const [goal, setGoal] = React.useState('');
  const [length, setLength] = React.useState('medium');
  const [locale, setLocale] = React.useState('en-US');
  const [mustInclude, setMustInclude] = React.useState('');
  const [mustAvoid, setMustAvoid] = React.useState('');
  const [cta, setCta] = React.useState('');
  const [emojiPolicy, setEmojiPolicy] = React.useState('minimal');
  const [hashtagPolicy, setHashtagPolicy] = React.useState('few');

  const handleStartAgents = () => {
    if (!workspaceId) {
      emitToast('Select A Workspace Before Generating A Post.', 'warning');
      return;
    }
    if (!topic.trim()) return;
    const payload: TextPostGenerationPayload = {
      topic: topic.trim(),
      tone,
      contentStyle,
      audience: audience.trim() || undefined,
      goal: goal.trim() || undefined,
      length,
      locale,
      mustInclude: linesToList(mustInclude),
      mustAvoid: linesToList(mustAvoid),
      cta: cta.trim() || undefined,
      emojiPolicy,
      hashtagPolicy,
    };
    setAgentPayload(payload);
    setStreamKey((k) => k + 1);
    setPhase('agents');
  };

  const handleBackFromAgents = () => {
    setPhase('form');
  };

  if (phase === 'agents' && agentPayload && workspaceId) {
    return (
      <TextPostAgentPipelineView
        key={streamKey}
        workspaceId={workspaceId}
        payload={agentPayload}
        onBack={handleBackFromAgents}
      />
    );
  }

  return (
    <Box>
      <Stack spacing={0.75} sx={{ mb: 3 }}>
        <Typography variant="h4" component="h1" fontWeight={600} sx={{ lineHeight: 1.25 }}>
          Text Post Generation
        </Typography>
        <Typography
          component="p"
          variant="body1"
          color="text.secondary"
          sx={{ maxWidth: 720, lineHeight: 1.65, mt: 0 }}
        >
          Use Our Advanced AI Agents To Interpret Your Brief, Match Your Tone And Structure, And Produce Polished
          LinkedIn Copy You Can Refine And Publish With Confidence.
        </Typography>
      </Stack>

      <Stack spacing={3}>
        <TextField
          label="Topic Or Intent"
          placeholder="Describe What This Post Should Cover: Launch, Lesson Learned, Hiring, Opinion, Event Recap, Or Other Angle."
          multiline
          minRows={5}
          fullWidth
          required
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          helperText="One Clear Paragraph Is Enough For The Agents To Work With."
        />

        <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
          <FormControl fullWidth required>
            <InputLabel id="tone-label">Tone Of Voice</InputLabel>
            <Select
              labelId="tone-label"
              label="Tone Of Voice"
              value={tone}
              onChange={(e: SelectChangeEvent) => setTone(e.target.value)}
            >
              {TONE_OF_VOICE_OPTIONS.map((opt) => (
                <MenuItem key={opt.value} value={opt.value}>
                  {opt.label}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          <FormControl fullWidth required>
            <InputLabel id="style-label">Content Style</InputLabel>
            <Select
              labelId="style-label"
              label="Content Style"
              value={contentStyle}
              onChange={(e: SelectChangeEvent) => setContentStyle(e.target.value)}
            >
              {CONTENT_STYLE_OPTIONS.map((opt) => (
                <MenuItem key={opt.value} value={opt.value}>
                  {opt.label}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Stack>

        <Divider>
          <Chip label="Optional Context" size="small" variant="outlined" />
        </Divider>

        <Accordion
          elevation={0}
          disableGutters
          sx={{ border: 1, borderColor: 'divider', borderRadius: 1, '&:before': { display: 'none' } }}
        >
          <AccordionSummary expandIcon={<ExpandMoreIcon />} aria-controls="advanced-content" id="advanced-header">
            <Typography fontWeight={600}>Audience, Goal, And Policies</Typography>
          </AccordionSummary>
          <AccordionDetails>
            <Stack spacing={2.5}>
              <TextField
                label="Audience"
                placeholder="E.g., B2B SaaS Founders In North America"
                fullWidth
                value={audience}
                onChange={(e) => setAudience(e.target.value)}
              />
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <FormControl fullWidth>
                  <InputLabel id="goal-label">Goal</InputLabel>
                  <Select
                    labelId="goal-label"
                    label="Goal"
                    value={goal}
                    displayEmpty
                    onChange={(e: SelectChangeEvent) => setGoal(e.target.value)}
                  >
                    <MenuItem value="">
                      <em>Let AI Infer</em>
                    </MenuItem>
                    {GOAL_OPTIONS.map((opt) => (
                      <MenuItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
                <FormControl fullWidth>
                  <InputLabel id="length-label">Length</InputLabel>
                  <Select
                    labelId="length-label"
                    label="Length"
                    value={length}
                    onChange={(e: SelectChangeEvent) => setLength(e.target.value)}
                  >
                    {LENGTH_OPTIONS.map((opt) => (
                      <MenuItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
                <FormControl fullWidth>
                  <InputLabel id="locale-label">Language</InputLabel>
                  <Select
                    labelId="locale-label"
                    label="Language"
                    value={locale}
                    onChange={(e: SelectChangeEvent) => setLocale(e.target.value)}
                  >
                    <MenuItem value="en-US">English (US)</MenuItem>
                    <MenuItem value="en-GB">English (UK)</MenuItem>
                    <MenuItem value="es-ES">Spanish</MenuItem>
                    <MenuItem value="fr-FR">French</MenuItem>
                  </Select>
                </FormControl>
              </Stack>
              <TextField
                label="Must Include (One Per Line)"
                placeholder="Names, Metrics, Legal Disclaimers, Or Links To Mention"
                multiline
                minRows={2}
                fullWidth
                value={mustInclude}
                onChange={(e) => setMustInclude(e.target.value)}
              />
              <TextField
                label="Must Avoid (One Per Line)"
                placeholder="Phrases, Competitors, Or Claims To Omit"
                multiline
                minRows={2}
                fullWidth
                value={mustAvoid}
                onChange={(e) => setMustAvoid(e.target.value)}
              />
              <TextField
                label="Call To Action"
                placeholder="Optional: What You Want Readers To Do Next"
                fullWidth
                value={cta}
                onChange={(e) => setCta(e.target.value)}
              />
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <FormControl fullWidth>
                  <InputLabel id="emoji-label">Emoji In Post</InputLabel>
                  <Select
                    labelId="emoji-label"
                    label="Emoji In Post"
                    value={emojiPolicy}
                    onChange={(e: SelectChangeEvent) => setEmojiPolicy(e.target.value)}
                  >
                    {EMOJI_POLICY_OPTIONS.map((opt) => (
                      <MenuItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
                <FormControl fullWidth>
                  <InputLabel id="hashtag-label">Hashtags</InputLabel>
                  <Select
                    labelId="hashtag-label"
                    label="Hashtags"
                    value={hashtagPolicy}
                    onChange={(e: SelectChangeEvent) => setHashtagPolicy(e.target.value)}
                  >
                    {HASHTAG_POLICY_OPTIONS.map((opt) => (
                      <MenuItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Stack>
            </Stack>
          </AccordionDetails>
        </Accordion>

        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} justifyContent="flex-end" alignItems="center">
          <Typography variant="caption" color="text.secondary" sx={{ mr: 'auto' }}>
            You Will See Each Agent Step In Real Time. The Server Uses OPENAI_API_KEY.
          </Typography>
          <Button variant="outlined" size="large" disabled>
            Save Draft
          </Button>
          <Button
            variant="contained"
            size="large"
            startIcon={<AutoAwesomeOutlinedIcon />}
            onClick={handleStartAgents}
            disabled={!topic.trim()}
          >
            Generate Post
          </Button>
        </Stack>
      </Stack>
    </Box>
  );
}
