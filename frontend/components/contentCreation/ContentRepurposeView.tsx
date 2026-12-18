'use client';

import * as React from 'react';
import { Box, Typography } from '@mui/material';
import { useRouter } from 'next/navigation';
import { ContentRepurposeSourceCard } from './contentRepurpose/ContentRepurposeSourceCard';
import {
  CONTENT_REPURPOSE_HUB_ORDER,
  CONTENT_REPURPOSE_SOURCES,
  getContentRepurposeSourcePath,
  type ContentRepurposeSourceId,
} from './contentRepurposeRoutes';

const hubGridSx = {
  display: 'grid',
  gridTemplateColumns: {
    xs: '1fr',
    sm: 'repeat(2, 1fr)',
  },
  gap: 2,
} as const;

export function ContentRepurposeView() {
  const router = useRouter();

  const handleCardClick = (id: ContentRepurposeSourceId) => {
    const path = getContentRepurposeSourcePath(id);
    if (path) router.push(path);
  };

  return (
    <Box sx={{ maxWidth: 1280, mx: 'auto' }}>

      <Box sx={hubGridSx}>
        {CONTENT_REPURPOSE_HUB_ORDER.map((id) => {
          const source = CONTENT_REPURPOSE_SOURCES[id];
          return (
            <ContentRepurposeSourceCard
              key={id}
              sourceId={source.id}
              title={source.title}
              description={source.description}
              tags={source.tags}
              premium={source.premium}
              onClick={() => handleCardClick(id)}
            />
          );
        })}
      </Box>
    </Box>
  );
}
