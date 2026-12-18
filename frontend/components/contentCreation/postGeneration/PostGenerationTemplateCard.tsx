'use client';

import * as React from 'react';
import { Box, Card, CardActionArea, Typography, alpha, useTheme } from '@mui/material';
import type { PostGenerationTemplateMethodId } from '../postGenerationRoutes';
import { PostGenerationTemplateIllustration } from './PostGenerationTemplateIllustrations';

export type PostGenerationTemplateCardProps = {
  templateId: PostGenerationTemplateMethodId;
  title: string;
  description: string;
  onClick: () => void;
};

const CARD_RADIUS = 1.5;

export function PostGenerationTemplateCard({
  templateId,
  title,
  description,
  onClick,
}: PostGenerationTemplateCardProps) {
  const theme = useTheme();

  return (
    <Card
      elevation={0}
      sx={{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        borderRadius: CARD_RADIUS,
        border: `1px solid ${theme.palette.divider}`,
        bgcolor: 'background.paper',
        overflow: 'hidden',
        transition: 'border-color 0.2s ease, box-shadow 0.2s ease, transform 0.2s ease',
        '&:hover': {
          borderColor: alpha(theme.palette.primary.main, 0.35),
          boxShadow: `0 8px 20px ${alpha(theme.palette.common.black, 0.07)}`,
          transform: 'translateY(-2px)',
        },
      }}
    >
      <CardActionArea
        onClick={onClick}
        sx={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'stretch',
          justifyContent: 'flex-start',
        }}
      >
        <Box
          sx={{
            position: 'relative',
            width: '100%',
            aspectRatio: '2.2 / 1',
            minHeight: 96,
            maxHeight: 120,
            overflow: 'hidden',
            flexShrink: 0,
          }}
        >
          <PostGenerationTemplateIllustration
            templateId={templateId}
            className="h-full w-full object-cover"
          />
        </Box>

        <Box
          sx={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'flex-start',
            textAlign: 'left',
            p: 1.5,
            gap: 0.5,
          }}
        >
          <Typography
            variant="subtitle2"
            component="h3"
            sx={{
              fontWeight: 700,
              fontSize: '0.875rem',
              lineHeight: 1.35,
              letterSpacing: '-0.01em',
              color: 'text.primary',
            }}
          >
            {title}
          </Typography>

          <Typography
            variant="caption"
            color="text.secondary"
            sx={{
              flex: 1,
              lineHeight: 1.45,
              fontSize: '0.75rem',
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
            }}
          >
            {description}
          </Typography>
        </Box>
      </CardActionArea>
    </Card>
  );
}
