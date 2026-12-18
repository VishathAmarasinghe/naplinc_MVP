'use client';

import * as React from 'react';
import {
  Box,
  Card,
  CardActionArea,
  CardContent,
  Chip,
  Stack,
  Typography,
  alpha,
  useTheme,
} from '@mui/material';
import AutoAwesomeOutlinedIcon from '@mui/icons-material/AutoAwesomeOutlined';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import LanguageOutlinedIcon from '@mui/icons-material/LanguageOutlined';
import YouTubeIcon from '@mui/icons-material/YouTube';
import EditNoteOutlinedIcon from '@mui/icons-material/EditNoteOutlined';
import LayersOutlinedIcon from '@mui/icons-material/LayersOutlined';
import type { ContentRepurposeSourceId } from '../contentRepurposeRoutes';

const ACCENT_BY_SOURCE: Record<ContentRepurposeSourceId, string> = {
  documents: '#8B5CF6',
  'web-content': '#3B82F6',
  youtube: '#F43F5E',
  notes: '#F59E0B',
  'multi-source': '#6366F1',
};

const ICON_BY_SOURCE: Record<ContentRepurposeSourceId, React.ReactNode> = {
  documents: <DescriptionOutlinedIcon />,
  'web-content': <LanguageOutlinedIcon />,
  youtube: <YouTubeIcon />,
  notes: <EditNoteOutlinedIcon />,
  'multi-source': <LayersOutlinedIcon />,
};

export type ContentRepurposeSourceCardProps = {
  sourceId: ContentRepurposeSourceId;
  title: string;
  description: string;
  tags: string[];
  premium?: boolean;
  onClick: () => void;
};

const CARD_RADIUS = 1.5;

export function ContentRepurposeSourceCard({
  sourceId,
  title,
  description,
  tags,
  premium,
  onClick,
}: ContentRepurposeSourceCardProps) {
  const theme = useTheme();
  const accent = ACCENT_BY_SOURCE[sourceId];
  const icon = ICON_BY_SOURCE[sourceId];

  return (
    <Card
      elevation={0}
      sx={{
        height: '100%',
        borderRadius: CARD_RADIUS,
        border: premium
          ? `1px solid ${alpha(accent, 0.4)}`
          : `1px solid ${theme.palette.divider}`,
        bgcolor: 'background.paper',
        transition: 'border-color 0.2s ease, box-shadow 0.2s ease, transform 0.2s ease',
        '&:hover': {
          borderColor: accent,
          boxShadow: `0 6px 20px ${alpha(accent, 0.12)}`,
          transform: 'translateY(-2px)',
        },
      }}
    >
      <CardActionArea onClick={onClick} sx={{ height: '100%' }}>
        <CardContent
          sx={{
            p: 2,
            display: 'flex',
            flexDirection: 'row',
            alignItems: 'flex-start',
            gap: 1.5,
            '&:last-child': { pb: 2 },
          }}
        >
          <Box
            sx={{
              flexShrink: 0,
              width: 40,
              height: 40,
              borderRadius: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: alpha(accent, 0.1),
              color: accent,
              '& .MuiSvgIcon-root': { fontSize: 22 },
            }}
          >
            {icon}
          </Box>

          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Stack direction="row" alignItems="flex-start" spacing={1} sx={{ mb: 0.5 }}>
              <Typography
                variant="subtitle2"
                component="h3"
                sx={{ fontWeight: 600, lineHeight: 1.35, flex: 1, minWidth: 0 }}
              >
                {title}
              </Typography>
              {premium ? (
                <Box
                  sx={{
                    flexShrink: 0,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 0.35,
                    px: 0.75,
                    py: 0.2,
                    borderRadius: 0.75,
                    bgcolor: alpha(accent, 0.1),
                    color: accent,
                  }}
                >
                  <AutoAwesomeOutlinedIcon sx={{ fontSize: 12 }} />
                  <Typography
                    variant="caption"
                    sx={{ fontWeight: 700, fontSize: '0.6rem', letterSpacing: '0.04em', lineHeight: 1 }}
                  >
                    PREMIUM
                  </Typography>
                </Box>
              ) : null}
            </Stack>

            <Typography
              variant="caption"
              color="text.secondary"
              sx={{
                lineHeight: 1.45,
                display: 'block',
                mb: tags.length ? 1 : 0,
              }}
            >
              {description}
            </Typography>

            {tags.length > 0 ? (
              <Stack direction="row" flexWrap="wrap" gap={0.5}>
                {tags.map((tag) => (
                  <Chip
                    key={tag}
                    label={tag}
                    size="small"
                    sx={{
                      height: 22,
                      fontSize: '0.65rem',
                      fontWeight: 600,
                      borderRadius: 0.75,
                      bgcolor: alpha(accent, 0.08),
                      color: accent,
                      border: `1px solid ${alpha(accent, 0.15)}`,
                      '& .MuiChip-label': { px: 0.75 },
                    }}
                  />
                ))}
              </Stack>
            ) : null}
          </Box>
        </CardContent>
      </CardActionArea>
    </Card>
  );
}

/** Icon box for workflow placeholder pages (matches hub card accent). */
export function ContentRepurposeSourceIcon({
  sourceId,
  size = 40,
}: {
  sourceId: ContentRepurposeSourceId;
  size?: number;
}) {
  const accent = ACCENT_BY_SOURCE[sourceId];
  const icon = ICON_BY_SOURCE[sourceId];

  return (
    <Box
      sx={{
        flexShrink: 0,
        width: size,
        height: size,
        borderRadius: 1,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: alpha(accent, 0.1),
        color: accent,
        '& .MuiSvgIcon-root': { fontSize: size * 0.55 },
      }}
    >
      {icon}
    </Box>
  );
}
