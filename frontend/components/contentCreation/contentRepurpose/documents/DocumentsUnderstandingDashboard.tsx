'use client';

import * as React from 'react';
import {
  Box,
  Button,
  Paper,
  Stack,
  Typography,
  useTheme,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import type { DocumentUnderstanding, PostBrief } from './documentsTypes';
import type { UnderstandingPoint } from '../shared/understandingPoints';
import { formatPointForBrief } from '../shared/understandingPoints';
import { isTextInBrief } from './postBriefHelpers';

export type DocumentsUnderstandingDashboardProps = {
  understanding: DocumentUnderstanding;
  brief: PostBrief;
  onAddToBrief: (kind: 'theme' | 'insight' | 'angle', text: string, sourceLabel: string) => void;
};

function InsightSection({
  title,
  items,
  accent,
  kind,
  brief,
  onAddToBrief,
}: {
  title: string;
  items: UnderstandingPoint[];
  accent: string;
  kind: 'theme' | 'insight' | 'angle';
  brief: PostBrief;
  onAddToBrief: DocumentsUnderstandingDashboardProps['onAddToBrief'];
}) {
  return (
    <Paper variant="outlined" sx={{ p: 2, borderRadius: 1.5, height: '100%' }}>
      <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1.5 }}>
        <Typography
          variant="caption"
          fontWeight={700}
          sx={{ letterSpacing: '0.08em', textTransform: 'uppercase', color: accent }}
        >
          {title}
        </Typography>
        <AddIcon sx={{ fontSize: 16, color: 'text.disabled' }} aria-hidden />
      </Stack>
      <Stack spacing={1.5}>
        {items.map((item) => {
          const briefText = formatPointForBrief(item);
          const inBrief =
            kind === 'angle'
              ? brief?.direction?.trim() === briefText.trim()
              : isTextInBrief(brief, briefText);
          return (
            <Box
              key={`${kind}-${item.topic}`}
              sx={{
                p: 1.5,
                borderRadius: 1,
                border: '1px solid',
                borderColor: 'divider',
                bgcolor: 'background.default',
              }}
            >
              <Typography variant="subtitle2" fontWeight={600} sx={{ lineHeight: 1.35, mb: 0.5 }}>
                {item.topic}
              </Typography>
              {item.description ? (
                <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.55, mb: 1 }}>
                  {item.description}
                </Typography>
              ) : null}
              <Button
                size="small"
                variant="text"
                disabled={inBrief}
                onClick={() => onAddToBrief(kind, briefText, title)}
                sx={{
                  p: 0,
                  minWidth: 0,
                  textTransform: 'none',
                  fontWeight: 600,
                  fontSize: '0.8125rem',
                  color: inBrief ? 'text.disabled' : 'primary.main',
                  '&:hover': { bgcolor: 'transparent', textDecoration: 'underline' },
                }}
              >
                {inBrief ? 'In brief' : 'Add to brief →'}
              </Button>
            </Box>
          );
        })}
      </Stack>
    </Paper>
  );
}

export function DocumentsUnderstandingDashboard({
  understanding,
  brief,
  onAddToBrief,
}: DocumentsUnderstandingDashboardProps) {
  const theme = useTheme();

  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' },
        gap: 2,
      }}
    >
      <InsightSection
        title="Key themes"
        items={understanding.themes}
        accent={theme.palette.primary.main}
        kind="theme"
        brief={brief}
        onAddToBrief={onAddToBrief}
      />
      <InsightSection
        title="Key insights"
        items={understanding.insights}
        accent={theme.palette.secondary.main}
        kind="insight"
        brief={brief}
        onAddToBrief={onAddToBrief}
      />
      <InsightSection
        title="Content angles"
        items={understanding.angles}
        accent={theme.palette.info.main}
        kind="angle"
        brief={brief}
        onAddToBrief={onAddToBrief}
      />
    </Box>
  );
}
