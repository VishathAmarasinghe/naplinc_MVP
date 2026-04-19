'use client';

import {
  AppsOutlined,
  BusinessOutlined,
  CommentBankOutlined,
  EditNoteOutlined,
  HomeOutlined,
  LinkOutlined,
  LockOutlined,
  NotificationsNoneOutlined,
  PaletteOutlined,
  PaymentsOutlined,
  PeopleOutline,
  PersonOutline,
  PsychologyOutlined,
  RecordVoiceOverOutlined,
  SettingsOutlined,
  TranslateOutlined,
  ViewColumnOutlined,
  VisibilityOutlined,
  WorkOutline,
} from '@mui/icons-material';
import { Box, List, ListItemButton, ListItemIcon, ListItemText, Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  getSettingsHref,
  SETTINGS_NAV_SECTIONS,
  type SettingsNavItemConfig,
} from './settingsNavConfig';

function navIconForItem(id: string) {
  switch (id) {
    case 'my-profile':
      return <PersonOutline fontSize="small" />;
    case 'general':
      return <HomeOutlined fontSize="small" />;
    case 'preferences':
      return <VisibilityOutlined fontSize="small" />;
    case 'applications':
      return <AppsOutlined fontSize="small" />;
    case 'security':
      return <LockOutlined fontSize="small" />;
    case 'notifications':
      return <NotificationsNoneOutlined fontSize="small" />;
    case 'workspace-profile':
      return <BusinessOutlined fontSize="small" />;
    case 'members':
      return <PeopleOutline fontSize="small" />;
    case 'connected-accounts':
      return <LinkOutlined fontSize="small" />;
    case 'language':
      return <TranslateOutlined fontSize="small" />;
    case 'content-dna':
      return <PsychologyOutlined fontSize="small" />;
    case 'content-writing-style':
      return <EditNoteOutlined fontSize="small" />;
    case 'linkedin-writing-styles':
      return <WorkOutline fontSize="small" />;
    case 'brand-kits':
      return <PaletteOutlined fontSize="small" />;
    case 'auto-plug-comments':
      return <CommentBankOutlined fontSize="small" />;
    case 'billing-subscription':
      return <PaymentsOutlined fontSize="small" />;
    case 'board-columns':
      return <ViewColumnOutlined fontSize="small" />;
    case 'ai-voice-profiles':
      return <RecordVoiceOverOutlined fontSize="small" />;
    default:
      return <SettingsOutlined fontSize="small" />;
  }
}

export function SettingsSubNav() {
  const theme = useTheme();
  const pathname = usePathname();
  const normalizedPath = pathname.replace(/\/$/, '');

  const renderItem = (item: SettingsNavItemConfig) => {
    const href = getSettingsHref(item.segmentPath);
    const selected = normalizedPath === href.replace(/\/$/, '');

    const activeColor =
      theme.palette.mode === 'dark' ? theme.palette.text.primary : '#000000';
    const idleColor = theme.palette.text.secondary;

    return (
      <ListItemButton
        key={item.id}
        component={Link}
        href={href}
        selected={selected}
        sx={{
          borderRadius: 1,
          mx: 1,
          my: 0.25,
          py: 1,
          px: 1.5,
          '&.Mui-selected': {
            backgroundColor: theme.palette.action.selected,
          },
          '&.Mui-selected:hover': {
            backgroundColor: theme.palette.action.hover,
          },
          '&:hover': {
            backgroundColor: theme.palette.action.hover,
          },
        }}
      >
        <ListItemIcon
          sx={{
            minWidth: 36,
            color: selected ? activeColor : idleColor,
            '& svg': { fontSize: 20 },
          }}
        >
          {navIconForItem(item.id)}
        </ListItemIcon>
        <ListItemText
          primary={item.label}
          slotProps={{
            primary: {
              sx: {
                fontSize: '0.875rem',
                fontWeight: selected ? 600 : 400,
                color: selected ? activeColor : idleColor,
              },
            },
          }}
        />
      </ListItemButton>
    );
  };

  return (
    <Box
      component="nav"
      aria-label="Settings sections"
      sx={{
        width: 280,
        flexShrink: 0,
        alignSelf: 'stretch',
        minHeight: 0,
        overflowY: 'auto',
        // borderRight: `1px solid ${theme.palette.divider}`,
        backgroundColor: theme.palette.background.paper,
        py: 1,
      }}
    >
      {SETTINGS_NAV_SECTIONS.map((section) => (
        <Box key={section.id} sx={{ mb: 1.5 }}>
          <Typography
            sx={{
              px: 2,
              pt: 1.5,
              pb: 1,
              fontSize: '0.75rem',
              fontWeight: 600,
              letterSpacing: '0.06em',
              color: 'text.secondary',
            }}
          >
            {section.title}
          </Typography>
          <List disablePadding>{section.items.map((item) => renderItem(item))}</List>
        </Box>
      ))}
    </Box>
  );
}
