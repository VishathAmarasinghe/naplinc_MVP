'use client';

import * as React from 'react';
import {
  Box,
  Button,
  FormControlLabel,
  IconButton,
  List,
  ListItem,
  ListItemText,
  Paper,
  Stack,
  Switch,
  Typography,
  alpha,
  useTheme,
} from '@mui/material';
import CloudUploadOutlinedIcon from '@mui/icons-material/CloudUploadOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import AutoAwesomeOutlinedIcon from '@mui/icons-material/AutoAwesomeOutlined';
import { nanoid } from 'nanoid';
import { emitToast } from '@/utils/toastEvents';
import type { DocumentUploadItem } from './documentsTypes';
import {
  DOCUMENTS_ACCEPT,
  DOCUMENTS_ACCEPT_LABEL,
  DOCUMENTS_MAX_FILE_BYTES,
  DOCUMENTS_MAX_FILES,
} from './documentsConstants';
import { formatFileSize } from './documentsFormat';

export type DocumentsUploadPhaseProps = {
  files: DocumentUploadItem[];
  saveToWorkspace: boolean;
  analyzing: boolean;
  onFilesChange: (files: DocumentUploadItem[]) => void;
  onSaveToWorkspaceChange: (value: boolean) => void;
  onAnalyze: () => void;
  latestSessionSlot?: React.ReactNode;
};

function isAcceptedFile(file: File): boolean {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const allowed = ['pdf', 'doc', 'docx', 'ppt', 'pptx', 'txt', 'md', 'rtf'];
  return allowed.includes(ext);
}

export function DocumentsUploadPhase({
  files,
  saveToWorkspace,
  analyzing,
  onFilesChange,
  onSaveToWorkspaceChange,
  onAnalyze,
  latestSessionSlot,
}: DocumentsUploadPhaseProps) {
  const theme = useTheme();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = React.useState(false);

  const addFiles = (incoming: FileList | File[]) => {
    const list = Array.from(incoming);
    if (!list.length) return;

    const next = [...files];
    for (const file of list) {
      if (next.length >= DOCUMENTS_MAX_FILES) {
        emitToast(`You can upload up to ${DOCUMENTS_MAX_FILES} files.`, 'warning');
        break;
      }
      if (!isAcceptedFile(file)) {
        emitToast(`"${file.name}" is not a supported format.`, 'warning');
        continue;
      }
      if (file.size > DOCUMENTS_MAX_FILE_BYTES) {
        emitToast(`"${file.name}" exceeds the 25 MB limit.`, 'warning');
        continue;
      }
      next.push({
        id: nanoid(),
        file,
        name: file.name,
        size: file.size,
      });
    }
    onFilesChange(next);
  };

  const removeFile = (id: string) => {
    onFilesChange(files.filter((f) => f.id !== id));
  };

  const canAnalyze = files.length > 0 && !analyzing;

  return (
    <Stack spacing={3} sx={{ maxWidth: 720 }}>
      {latestSessionSlot}

      <Paper
        variant="outlined"
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          if (e.dataTransfer.files?.length) addFiles(e.dataTransfer.files);
        }}
        onClick={() => inputRef.current?.click()}
        sx={{
          p: { xs: 3, sm: 4 },
          borderRadius: 1.5,
          borderStyle: 'dashed',
          borderWidth: 2,
          cursor: files.length >= DOCUMENTS_MAX_FILES ? 'default' : 'pointer',
          textAlign: 'center',
          bgcolor: dragOver
            ? alpha(theme.palette.primary.main, 0.06)
            : alpha(theme.palette.action.hover, 0.04),
          borderColor: dragOver ? theme.palette.primary.main : theme.palette.divider,
          transition: 'border-color 0.2s ease, background-color 0.2s ease',
          opacity: files.length >= DOCUMENTS_MAX_FILES ? 0.65 : 1,
          pointerEvents: files.length >= DOCUMENTS_MAX_FILES ? 'none' : 'auto',
        }}
      >
        <input
          ref={inputRef}
          type="file"
          hidden
          multiple
          accept={DOCUMENTS_ACCEPT}
          onChange={(e) => {
            if (e.target.files) addFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <CloudUploadOutlinedIcon sx={{ fontSize: 40, color: 'primary.main', mb: 1.5 }} />
        <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 0.5 }}>
          Drag and drop your documents
        </Typography>
        <Typography variant="body2" color="text.secondary">
          or click to browse · {DOCUMENTS_ACCEPT_LABEL} · max {DOCUMENTS_MAX_FILES} files
        </Typography>
      </Paper>

      {files.length > 0 ? (
        <Paper variant="outlined" sx={{ borderRadius: 1.5, overflow: 'hidden' }}>
          <Box sx={{ px: 2, py: 1.25, borderBottom: `1px solid ${theme.palette.divider}` }}>
            <Typography variant="caption" fontWeight={700} sx={{ letterSpacing: '0.06em', textTransform: 'uppercase' }}>
              Selected files ({files.length}/{DOCUMENTS_MAX_FILES})
            </Typography>
          </Box>
          <List dense disablePadding>
            {files.map((item) => (
              <ListItem
                key={item.id}
                secondaryAction={
                  <IconButton
                    edge="end"
                    size="small"
                    aria-label={`Remove ${item.name}`}
                    onClick={() => removeFile(item.id)}
                    disabled={analyzing}
                  >
                    <DeleteOutlineIcon fontSize="small" />
                  </IconButton>
                }
                sx={{ px: 2 }}
              >
                <DescriptionOutlinedIcon sx={{ mr: 1.5, color: 'primary.main', fontSize: 20 }} />
                <ListItemText
                  primary={item.name}
                  secondary={formatFileSize(item.size)}
                  primaryTypographyProps={{ variant: 'body2', fontWeight: 500 }}
                  secondaryTypographyProps={{ variant: 'caption' }}
                />
              </ListItem>
            ))}
          </List>
        </Paper>
      ) : null}

      <FormControlLabel
        control={
          <Switch
            checked={saveToWorkspace}
            onChange={(e) => onSaveToWorkspaceChange(e.target.checked)}
            disabled={analyzing}
          />
        }
        label={
          <Typography variant="body2" color="text.secondary">
            Save documents to workspace for future sessions
          </Typography>
        }
      />

      <Box>
        <Button
          variant="contained"
          size="large"
          startIcon={<AutoAwesomeOutlinedIcon />}
          disabled={!canAnalyze}
          onClick={onAnalyze}
          sx={{ minWidth: 200 }}
        >
          {analyzing ? 'Analyzing…' : 'Analyze Documents'}
        </Button>
      </Box>
    </Stack>
  );
}
