'use client';

import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import Chip from '@mui/material/Chip';
import { alpha } from '@mui/material/styles';
import AutoAwesomeRoundedIcon from '@mui/icons-material/AutoAwesomeRounded';
import ViewCarouselRoundedIcon from '@mui/icons-material/ViewCarouselRounded';
import GroupsRoundedIcon from '@mui/icons-material/GroupsRounded';
import InsightsRoundedIcon from '@mui/icons-material/InsightsRounded';
import { NaplincLogo } from '@/components/auth/NaplincLogo';

const items = [
  {
    icon: <AutoAwesomeRoundedIcon sx={{ color: 'primary.main', fontSize: 28 }} />,
    title: 'AI post generation',
    description:
      'Generate scroll-stopping posts, carousels, and ideas that match your unique voice. Grow your LinkedIn presence faster with AI that truly understands you.',
  },
  {
    icon: <ViewCarouselRoundedIcon sx={{ color: 'primary.main', fontSize: 28 }} />,
    title: '100+ carousel templates',
    description:
      'Turn ideas into stunning carousel posts with AI. Choose from 100+ templates or build custom designs with full control over every slide.',
  },
  {
    icon: <GroupsRoundedIcon sx={{ color: 'primary.main', fontSize: 28 }} />,
    title: 'Inspired by top creators',
    description:
      'Naplinc analyzes your account, surfaces viral posts in your niche, and generates personalized content ideas based on what is working for others.',
  },
  {
    icon: <InsightsRoundedIcon sx={{ color: 'primary.main', fontSize: 28 }} />,
    title: 'Analytics that drive growth',
    description:
      'Deep insights by post, profile, and network. Track engagement, spot trends, and get AI-powered recommendations to improve every publish.',
  },
];

export default function Content() {
  return (
    <Stack sx={{ flexDirection: 'column', gap: 3, maxWidth: 480, width: '100%' }}>
      <Stack direction="row" alignItems="center" gap={1.5}>
        <NaplincLogo size={24} />
        <Typography variant="h6" component="span" sx={{ fontWeight: 800, letterSpacing: '-0.03em' }}>
          Naplinc
        </Typography>
      </Stack>
      <Chip
        label="AI-Powered LinkedIn Companion"
        size="small"
        sx={{
          alignSelf: 'flex-start',
          fontWeight: 600,
          bgcolor: (theme) => alpha(theme.palette.primary.main, 0.12),
          color: 'primary.main',
          border: 1,
          borderColor: (theme) => alpha(theme.palette.primary.main, 0.35),
        }}
      />
      <Typography
        variant="h4"
        component="h2"
        sx={{ fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1.2 }}
      >
        Your LinkedIn content,{' '}
        <Box component="span" sx={{ color: 'primary.main' }}>
          supercharged by AI
        </Box>
      </Typography>
      <Typography variant="body1" color="text.secondary" sx={{ lineHeight: 1.6 }}>
        From idea to viral post, Naplinc helps you dominate LinkedIn with tools built for creators, founders, and teams
        who live on the feed.
      </Typography>
      <Stack sx={{ gap: 3, mt: 1, width: '100%' }}>
        {items.map((item) => (
          <Stack
            key={item.title}
            direction="row"
            sx={{ gap: 2, alignItems: 'flex-start', textAlign: 'left', width: '100%' }}
          >
            <Box
              sx={{
                width: 48,
                height: 48,
                borderRadius: 2,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                bgcolor: (theme) => alpha(theme.palette.primary.main, 0.1),
                flexShrink: 0,
              }}
            >
              {item.icon}
            </Box>
            <Box>
              <Typography gutterBottom sx={{ fontWeight: 700 }}>
                {item.title}
              </Typography>
              <Typography variant="body2" sx={{ color: 'text.secondary', lineHeight: 1.6 }}>
                {item.description}
              </Typography>
            </Box>
          </Stack>
        ))}
      </Stack>
    </Stack>
  );
}
