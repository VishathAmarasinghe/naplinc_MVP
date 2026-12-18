'use client';

import React from 'react';
import { Box, Typography, Card, CardActionArea, CardContent, useTheme, alpha } from '@mui/material';
import { PostGenerationTemplateCard } from './postGeneration/PostGenerationTemplateCard';
import type { PostGenerationTemplateMethodId } from './postGenerationRoutes';
import { useRouter } from 'next/navigation';

import EditIcon from '@mui/icons-material/Edit';
import MicIcon from '@mui/icons-material/Mic';
import SmartToyIcon from '@mui/icons-material/SmartToy';
import ChatIcon from '@mui/icons-material/Chat';

import { getPostGenerationMethodPath } from './postGenerationRoutes';

type IconCardItem = {
  id: string;
  title: string;
  description: string;
  icon: React.ReactNode;
  color: string;
};

type TemplateCardItem = {
  id: PostGenerationTemplateMethodId;
  title: string;
  description: string;
};

const startMethodItems: IconCardItem[] = [
  {
    id: 'scratch',
    title: 'Generate Post From Scratch',
    description:
      'Start with an idea, topic, question, or pasted notes — AI turns it into a full LinkedIn post.',
    icon: <EditIcon />,
    color: '#8B5CF6',
  },
  {
    id: 'audio',
    title: 'Generate Post From Audio',
    description: 'Record your thoughts and convert them into a structured LinkedIn post.',
    icon: <MicIcon />,
    color: '#3B82F6',
  },
  {
    id: 'ghostwriter',
    title: 'AI Ghostwriter',
    description: 'Answer focused questions step by step — AI drafts your post when you are ready.',
    icon: <SmartToyIcon />,
    color: '#6366F1',
  },
  {
    id: 'conversation',
    title: 'Ideation Chat',
    description: 'Think out loud with AI, explore freely, then draft when the idea feels clear.',
    icon: <ChatIcon />,
    color: '#EC4899',
  },
];

const templateItems: TemplateCardItem[] = [
  {
    id: 'book-learnings',
    title: 'Share Your Learnings From A Book',
    description: 'Turn book insights into a structured LinkedIn post.',
  },
  {
    id: 'recent-learning',
    title: 'Share Your Recent Learning',
    description: 'Convert something you recently learned into a post.',
  },
  {
    id: 'tool-love',
    title: 'Share A Tool You Love',
    description: 'Explain why a tool is useful and how you use it.',
  },
  {
    id: 'recent-struggle',
    title: 'Share A Recent Struggle',
    description: 'Turn a challenge or failure into a storytelling post.',
  },
  {
    id: 'tips-topic',
    title: 'Share Tips On A Topic',
    description: 'Provide value-driven tips on any topic of interest.',
  },
];

const CARD_BORDER_RADIUS = 1.5;

const startMethodsGridSx = {
  display: 'grid',
  gridTemplateColumns: {
    xs: '1fr',
    sm: 'repeat(2, 1fr)',
  },
  gap: 2,
} as const;

const templateGridSx = {
  display: 'grid',
  gridTemplateColumns: {
    xs: '1fr',
    sm: 'repeat(2, 1fr)',
    md: 'repeat(3, 1fr)',
    xl: 'repeat(5, 1fr)',
  },
  gap: 2,
} as const;

export const PostGenerationView = () => {
  const theme = useTheme();
  const router = useRouter();

  const handleCardClick = (id: string) => {
    const path = getPostGenerationMethodPath(id);
    if (path) {
      router.push(path);
    }
  };

  const renderStartMethodsSection = () => (
    <Box sx={{ mb: 5 }}>

      <Box sx={startMethodsGridSx}>
        {startMethodItems.map((item) => (
          <Card
            key={item.id}
            elevation={0}
            sx={{
              height: '100%',
              border: `1px solid ${theme.palette.divider}`,
              borderRadius: CARD_BORDER_RADIUS,
              transition: 'border-color 0.2s ease, box-shadow 0.2s ease, transform 0.2s ease',
              '&:hover': {
                borderColor: item.color,
                boxShadow: `0 6px 20px ${alpha(item.color, 0.12)}`,
                transform: 'translateY(-2px)',
              },
            }}
          >
            <CardActionArea onClick={() => handleCardClick(item.id)} sx={{ height: '100%' }}>
              <CardContent
                sx={{
                  p: 2,
                  display: 'flex',
                  flexDirection: 'row',
                  alignItems: 'flex-start',
                  gap: 1.5,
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
                    backgroundColor: alpha(item.color, 0.1),
                    color: item.color,
                    '& .MuiSvgIcon-root': { fontSize: 22 },
                  }}
                >
                  {item.icon}
                </Box>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography
                    variant="subtitle2"
                    sx={{ fontWeight: 600, mb: 0.5, lineHeight: 1.35 }}
                  >
                    {item.title}
                  </Typography>
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ lineHeight: 1.45, display: 'block' }}
                  >
                    {item.description}
                  </Typography>
                </Box>
              </CardContent>
            </CardActionArea>
          </Card>
        ))}
      </Box>
    </Box>
  );

  const renderTemplateSection = () => (
    <Box sx={{ mb: 2 }}>
      <Box sx={{ mb: 2.5 }}>
        <Typography
          variant="h5"
          sx={{
            fontWeight: 500,
            fontSize: '1.0rem',
            color: theme.palette.text.secondary,
            mb: 0.5,
            letterSpacing: '-0.02em',
          }}
        >
          Popular Post Templates
        </Typography>
        {/* <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 720 }}>
          Proven structures to shape your message — each opens a guided starting point.
        </Typography> */}
      </Box>

      <Box sx={templateGridSx}>
        {templateItems.map((item) => (
          <PostGenerationTemplateCard
            key={item.id}
            templateId={item.id}
            title={item.title}
            description={item.description}
            onClick={() => handleCardClick(item.id)}
          />
        ))}
      </Box>
    </Box>
  );

  return (
    <Box sx={{ maxWidth: 1280, mx: 'auto' }}>
      {renderStartMethodsSection()}
      {renderTemplateSection()}
    </Box>
  );
};
