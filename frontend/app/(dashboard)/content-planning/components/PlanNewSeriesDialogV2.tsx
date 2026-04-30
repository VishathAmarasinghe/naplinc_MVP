'use client';

import * as React from 'react';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import AutoAwesomeRoundedIcon from '@mui/icons-material/AutoAwesomeRounded';
import AddCircleOutlineRoundedIcon from '@mui/icons-material/AddCircleOutlineRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import PictureAsPdfRoundedIcon from '@mui/icons-material/PictureAsPdfRounded';
import ArticleRoundedIcon from '@mui/icons-material/ArticleRounded';
import InsertDriveFileRoundedIcon from '@mui/icons-material/InsertDriveFileRounded';
import YouTubeIcon from '@mui/icons-material/YouTube';
import LinkRoundedIcon from '@mui/icons-material/LinkRounded';
import LinkedInIcon from '@mui/icons-material/LinkedIn';
import {
  Autocomplete,
  Box,
  Button,
  Card,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  Stack,
  Step,
  StepLabel,
  Stepper,
  TextField,
  Typography,
} from '@mui/material';
import { CreateContentPlanPayload, KnowledgeBaseInput } from '../types';
import { PlanGenerationLoadingState } from './PlanGenerationLoadingState';

interface Props {
  open: boolean;
  onClose: () => void;
  onGenerated: (payload: CreateContentPlanPayload) => void;
}

interface NoteItem { id: string; text: string }
interface LinkItem { id: string; url: string }
const id = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const STEPS = ['Basics & Audience', 'Knowledge Base', 'Review'];
const GOAL_OPTIONS = ['Build Authority', 'Increase Reach', 'Generate Leads', 'Educate Audience'];
const POST_COUNT_OPTIONS = [3, 5, 7, 10];
const AUDIENCE_PRESETS = ['Founders', 'Developers', 'Job Seekers', 'Marketing Leads'];

const fileIcon = (file: File) => {
  const ext = file.name.split('.').pop()?.toLowerCase();
  if (ext === 'pdf') return <PictureAsPdfRoundedIcon color="error" />;
  if (ext === 'doc' || ext === 'docx' || ext === 'txt') return <ArticleRoundedIcon color="primary" />;
  return <InsertDriveFileRoundedIcon color="action" />;
};

const linkIcon = (url: string) => {
  const v = url.toLowerCase();
  if (v.includes('youtube.com') || v.includes('youtu.be')) return <YouTubeIcon color="error" />;
  if (v.includes('linkedin.com')) return <LinkedInIcon color="primary" />;
  return <LinkRoundedIcon color="action" />;
};

export function PlanNewSeriesDialogV2({ open, onClose, onGenerated }: Props) {
  const [step, setStep] = React.useState(0);
  const [generating, setGenerating] = React.useState(false);
  const [loadingStep, setLoadingStep] = React.useState(0);
  const [topic, setTopic] = React.useState('');
  const [goal, setGoal] = React.useState(GOAL_OPTIONS[0] ?? '');
  const [postCount, setPostCount] = React.useState(5);
  const [audiences, setAudiences] = React.useState<string[]>([]);
  const [audienceNotes, setAudienceNotes] = React.useState('');
  const [notes, setNotes] = React.useState<NoteItem[]>([{ id: id(), text: '' }]);
  const [links, setLinks] = React.useState<LinkItem[]>([{ id: id(), url: '' }]);
  const [files, setFiles] = React.useState<File[]>([]);

  React.useEffect(() => {
    if (!open) {
      setStep(0); setGenerating(false); setLoadingStep(0);
      setTopic(''); setGoal(GOAL_OPTIONS[0] ?? ''); setPostCount(5);
      setAudiences([]); setAudienceNotes('');
      setNotes([{ id: id(), text: '' }]); setLinks([{ id: id(), url: '' }]); setFiles([]);
    }
  }, [open]);

  const canProceed = topic.trim() && goal.trim() && postCount > 0;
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

  React.useEffect(() => {
    if (!generating) return;
    if (loadingStep >= 3) {
      const t = window.setTimeout(() => onGenerated(payload), 450);
      return () => window.clearTimeout(t);
    }
    const t = window.setTimeout(() => setLoadingStep((p) => p + 1), 900);
    return () => window.clearTimeout(t);
  }, [generating, loadingStep, onGenerated, payload]);

  return (
    <Dialog open={open} onClose={generating ? undefined : onClose} fullWidth maxWidth={false} PaperProps={{ sx: { width: '70vw', minHeight: '50vh', maxHeight: '75vh' } }}>
      <DialogTitle sx={{ pr: 6 }}>
        Plan New Series
        {!generating && <IconButton aria-label="Close dialog" onClick={onClose} sx={{ position: 'absolute', right: 12, top: 12 }}><CloseRoundedIcon /></IconButton>}
      </DialogTitle>
      <DialogContent dividers sx={{ overflowY: 'auto' }}>
        {!generating && <Stepper activeStep={step} sx={{ mb: 3 }}>{STEPS.map((s) => <Step key={s}><StepLabel>{s}</StepLabel></Step>)}</Stepper>}
        {generating ? <PlanGenerationLoadingState activeStepIndex={Math.min(loadingStep, 2)} /> : (
          <>
            {step === 0 && (
              <Stack spacing={2}>
                <TextField label="Topic" value={topic} onChange={(e) => setTopic(e.target.value)} fullWidth required />
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                  <Autocomplete freeSolo options={GOAL_OPTIONS} value={goal} onChange={(_, v) => setGoal(v ?? '')} onInputChange={(_, v) => setGoal(v)} sx={{ flex: 1 }} renderInput={(p) => <TextField {...p} label="Goal (select or type your own)" />} />
                  <TextField sx={{ flex: 1 }} label="Number Of Posts" value={postCount} onChange={(e) => setPostCount(Number(e.target.value))} select SelectProps={{ native: true }}>
                    {POST_COUNT_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
                  </TextField>
                </Stack>
                <Divider />
                <Autocomplete
                  multiple freeSolo options={AUDIENCE_PRESETS} value={audiences}
                  onChange={(_, v) => setAudiences(Array.from(new Set(v.map((x) => x.trim()).filter(Boolean))))}
                  renderTags={(v, props) => v.map((o, i) => <Chip {...props({ index: i })} key={o} label={o} size="small" color="primary" />)}
                  renderInput={(p) => <TextField {...p} label="Audience (chips or manual)" />}
                />
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                  {AUDIENCE_PRESETS.filter((p) => !audiences.includes(p)).map((p) => (
                    <Chip key={p} label={p} clickable variant="outlined" onClick={() => setAudiences((prev) => [...prev, p])} />
                  ))}
                </Stack>
                <TextField label="Notes Or More Details" value={audienceNotes} onChange={(e) => setAudienceNotes(e.target.value)} multiline minRows={4} fullWidth />
              </Stack>
            )}
            {step === 1 && (
              <Stack spacing={2.5}>
                <Stack spacing={1.25}>
                  <Stack direction="row" justifyContent="space-between"><Typography variant="subtitle1" fontWeight={600}>Notes</Typography><Button variant="outlined" startIcon={<AddCircleOutlineRoundedIcon />} onClick={() => setNotes((prev) => [...prev, { id: id(), text: '' }])}>Add Note</Button></Stack>
                  {notes.map((n, i) => (
                    <Card key={n.id} variant="outlined" sx={{ p: 1.5 }}>
                      <Stack spacing={1}>
                        <Stack direction="row" justifyContent="space-between" alignItems="center"><Typography variant="caption">Note {i + 1}</Typography><IconButton size="small" onClick={() => setNotes((prev) => (prev.length === 1 ? prev : prev.filter((x) => x.id !== n.id)))}><DeleteOutlineRoundedIcon fontSize="small" /></IconButton></Stack>
                        <TextField label="Knowledge note" value={n.text} onChange={(e) => setNotes((prev) => prev.map((x) => (x.id === n.id ? { ...x, text: e.target.value } : x)))} multiline minRows={4} fullWidth />
                      </Stack>
                    </Card>
                  ))}
                </Stack>
                <Divider />
                <Stack spacing={1.25}>
                  <Stack direction="row" justifyContent="space-between"><Typography variant="subtitle1" fontWeight={600}>Upload Files</Typography><Button variant="outlined" component="label" startIcon={<AddCircleOutlineRoundedIcon />}>Add Files<input hidden type="file" multiple accept=".pdf,.doc,.docx,.txt" onChange={(e) => { const incoming = Array.from(e.target.files ?? []); if (incoming.length) setFiles((prev) => [...prev, ...incoming]); e.currentTarget.value = ''; }} /></Button></Stack>
                  {files.map((f, idx) => (
                    <Card key={`${f.name}-${f.lastModified}-${idx}`} variant="outlined" sx={{ p: 1.5 }}>
                      <Stack direction="row" spacing={1.25} alignItems="center">
                        {fileIcon(f)}
                        <Box sx={{ minWidth: 0, flex: 1 }}><Typography variant="body2" fontWeight={600} noWrap>{f.name}</Typography><Typography variant="caption" color="text.secondary">{Math.ceil(f.size / 1024)} KB</Typography></Box>
                        <IconButton size="small" onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}><DeleteOutlineRoundedIcon fontSize="small" /></IconButton>
                      </Stack>
                    </Card>
                  ))}
                </Stack>
                <Divider />
                <Stack spacing={1.25}>
                  <Stack direction="row" justifyContent="space-between"><Typography variant="subtitle1" fontWeight={600}>Links</Typography><Button variant="outlined" startIcon={<AddCircleOutlineRoundedIcon />} onClick={() => setLinks((prev) => [...prev, { id: id(), url: '' }])}>Add Link</Button></Stack>
                  {links.map((l, i) => (
                    <Card key={l.id} variant="outlined" sx={{ p: 1.5 }}>
                      <Stack direction="row" spacing={1.25} alignItems="flex-start">
                        <Box sx={{ pt: 1 }}>{linkIcon(l.url)}</Box>
                        <TextField label={`Link ${i + 1}`} value={l.url} onChange={(e) => setLinks((prev) => prev.map((x) => (x.id === l.id ? { ...x, url: e.target.value } : x)))} fullWidth />
                        <IconButton size="small" onClick={() => setLinks((prev) => (prev.length === 1 ? prev : prev.filter((x) => x.id !== l.id)))} sx={{ mt: 0.5 }}><DeleteOutlineRoundedIcon fontSize="small" /></IconButton>
                      </Stack>
                    </Card>
                  ))}
                </Stack>
              </Stack>
            )}
            {step === 2 && (
              <Box sx={{ bgcolor: 'action.hover', borderRadius: 2, p: 2 }}>
                <Typography variant="body2"><strong>Topic:</strong> {payload.topic || 'Not set'}</Typography>
                <Typography variant="body2"><strong>Goal:</strong> {payload.goal}</Typography>
                <Typography variant="body2"><strong>Posts:</strong> {payload.postCount}</Typography>
              </Box>
            )}
          </>
        )}
      </DialogContent>
      {!generating && (
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={onClose}>Cancel</Button>
          {step > 0 && <Button onClick={() => setStep((s) => Math.max(s - 1, 0))} variant="outlined">Back</Button>}
          {step === 1 && <Button onClick={() => setStep(2)} variant="text">Skip & Generate</Button>}
          {step < STEPS.length - 1 ? (
            <Button onClick={() => setStep((s) => Math.min(s + 1, STEPS.length - 1))} variant="contained" disabled={step === 0 && !canProceed}>
              Next
            </Button>
          ) : (
            <Button onClick={() => setGenerating(true)} variant="contained" startIcon={<AutoAwesomeRoundedIcon />}>Generate Plan</Button>
          )}
        </DialogActions>
      )}
    </Dialog>
  );
}
