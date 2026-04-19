'use client';

import React from 'react';
import {
  AppBar,
  Toolbar,
  Box,
  Typography,
  IconButton,
  Chip,
  useTheme,
  styled,
  Menu,
  MenuItem,
  ListItemIcon,
  ListItemText,
  Divider,
  Badge,
  Avatar,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import ArrowDropDownIcon from '@mui/icons-material/ArrowDropDown';
import SearchIcon from '@mui/icons-material/Search';
import LanguageIcon from '@mui/icons-material/Language';
import LightModeOutlinedIcon from '@mui/icons-material/LightModeOutlined';
import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined';
import NotificationsIcon from '@mui/icons-material/Notifications';
import PeopleIcon from '@mui/icons-material/People';
import LocalFloristIcon from '@mui/icons-material/LocalFlorist';
import LogoutIcon from '@mui/icons-material/Logout';
import AddIcon from '@mui/icons-material/Add';
import WorkspacesOutlinedIcon from '@mui/icons-material/WorkspacesOutlined';
import { TopbarProps, type TeamOption } from './types';
import { SIDEBAR_WIDTHS, TOPBAR_HEIGHT, TOPBAR_DIMENSIONS } from '../../constants';
import { useColorMode, type ColorMode } from '../ThemeProvider';

const StyledAppBar = styled(AppBar)(({ theme }) => ({
  // Match drawer (`MuiDrawer-paper`): AppBar's default `color="default"` uses grey[900] in dark mode.
  backgroundColor: theme.palette.background.paper,
  backgroundImage: 'none',
  color: theme.palette.text.primary,
  boxShadow: 'none',
  borderBottom: `1px solid ${theme.palette.divider}`,
  zIndex: theme.zIndex.drawer + 1,
}));

const TeamSelector = styled(Box)(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  cursor: 'pointer',
  padding: theme.spacing(0.5, 1),
  borderRadius: theme.shape.borderRadius,
  '&:hover': {
    backgroundColor: theme.palette.action.hover,
  },
}));

const PlanChip = styled(Chip)(({ theme }) => ({
  height: TOPBAR_DIMENSIONS.PLAN_CHIP_HEIGHT,
  fontSize: TOPBAR_DIMENSIONS.PLAN_CHIP_FONT_SIZE,
  fontWeight: 500,
  backgroundColor:
    theme.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.08)' : theme.palette.grey[200],
  color: theme.palette.text.secondary,
  '& .MuiChip-label': {
    padding: theme.spacing(0, TOPBAR_DIMENSIONS.PLAN_CHIP_PADDING),
  },
}));

const SearchButton = styled(Box)(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: theme.spacing(TOPBAR_DIMENSIONS.SEARCH_BUTTON_GAP),
  padding: theme.spacing(
    TOPBAR_DIMENSIONS.SEARCH_BUTTON_PADDING.vertical,
    TOPBAR_DIMENSIONS.SEARCH_BUTTON_PADDING.horizontal
  ),
  borderRadius: theme.shape.borderRadius,
  border: `1px solid ${theme.palette.divider}`,
  backgroundColor: theme.palette.background.paper,
  cursor: 'pointer',
  transition: 'all 0.2s ease',
  '&:hover': {
    backgroundColor: theme.palette.action.hover,
    borderColor: theme.palette.primary.main,
  },
}));

const LanguageButton = styled(IconButton)(({ theme }) => ({
  width: TOPBAR_DIMENSIONS.LANGUAGE_BUTTON_SIZE,
  height: TOPBAR_DIMENSIONS.LANGUAGE_BUTTON_SIZE,
  borderRadius: theme.shape.borderRadius,
  border: `1px solid ${theme.palette.divider}`,
  '&:hover': {
    backgroundColor: theme.palette.action.hover,
  },
}));

const NotificationButton = styled(IconButton)(({ theme }) => ({
  width: TOPBAR_DIMENSIONS.NOTIFICATION_BUTTON_SIZE,
  height: TOPBAR_DIMENSIONS.NOTIFICATION_BUTTON_SIZE,
  borderRadius: theme.shape.borderRadius,
  border: `1px solid ${theme.palette.divider}`,
  '&:hover': {
    backgroundColor: theme.palette.action.hover,
  },
}));

const ProfileAvatar = styled(Avatar)(({ theme }) => ({
  width: TOPBAR_DIMENSIONS.PROFILE_AVATAR_SIZE,
  height: TOPBAR_DIMENSIONS.PROFILE_AVATAR_SIZE,
  cursor: 'pointer',
  border: `${TOPBAR_DIMENSIONS.PROFILE_AVATAR_BORDER}px solid ${theme.palette.primary.main}`,
  fontSize: '0.95rem',
  fontWeight: 600,
  '&:hover': {
    opacity: 0.88,
  },
}));

function getProfileMenuInitial(profile: TopbarProps['profile']): string {
  if (!profile) return 'U';
  const fromName = profile.name?.trim();
  if (fromName) return fromName.charAt(0).toUpperCase();
  const fromEmail = profile.email?.trim();
  if (fromEmail) return fromEmail.charAt(0).toUpperCase();
  return 'U';
}

const TEAM_FALLBACK_GRADIENT = 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)';

function TeamMark({ team, size }: { team: Pick<TeamOption, 'name' | 'imageUrl' | 'icon'>; size: number }) {
  const [imgFailed, setImgFailed] = React.useState(false);

  React.useEffect(() => {
    setImgFailed(false);
  }, [team.imageUrl, team.icon]);

  if (team.icon) {
    return (
      <Box
        sx={{
          width: size,
          height: size,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        {team.icon}
      </Box>
    );
  }

  const url = team.imageUrl?.trim();
  if (url && !imgFailed) {
    return (
      <Avatar
        variant="rounded"
        src={url}
        alt=""
        onError={() => setImgFailed(true)}
        sx={{
          width: size,
          height: size,
          borderRadius: 1,
          fontSize: Math.max(12, size * 0.38),
          flexShrink: 0,
          border: (t) => `1px solid ${t.palette.divider}`,
        }}
      >
        {team.name?.trim().charAt(0).toUpperCase() || 'W'}
      </Avatar>
    );
  }

  return (
    <Box
      sx={{
        width: size,
        height: size,
        borderRadius: 1,
        flexShrink: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: TEAM_FALLBACK_GRADIENT,
      }}
    >
      <WorkspacesOutlinedIcon sx={{ fontSize: Math.max(16, size * 0.58), color: '#fff' }} />
    </Box>
  );
}

export default function Topbar({
  team,
  onTeamChange,
  onAddWorkspace,
  teams = [],
  sidebarOpen = true,
  sidebarWidth = SIDEBAR_WIDTHS.EXPANDED,
  sidebarCollapsedWidth = SIDEBAR_WIDTHS.COLLAPSED,
  searchPlaceholder = 'Search',
  searchShortcut = '⌘K',
  onSearchClick,
  language = 'en',
  onLanguageChange,
  languages = [],
  notifications = [],
  onNotificationClick,
  profile,
  onLogout,
}: TopbarProps) {
  const theme = useTheme();
  const { mode, setMode } = useColorMode();
  const [teamMenuAnchor, setTeamMenuAnchor] = React.useState<null | HTMLElement>(null);
  const [languageMenuAnchor, setLanguageMenuAnchor] = React.useState<null | HTMLElement>(null);
  const [profileMenuAnchor, setProfileMenuAnchor] = React.useState<null | HTMLElement>(null);
  const [avatarImgFailed, setAvatarImgFailed] = React.useState(false);

  React.useEffect(() => {
    setAvatarImgFailed(false);
  }, [profile?.avatar]);

  const handleTeamClick = (event: React.MouseEvent<HTMLElement>) => {
    if (teams.length > 0 || onAddWorkspace) {
      setTeamMenuAnchor(event.currentTarget);
    }
  };

  const handleAddWorkspaceClick = () => {
    handleTeamMenuClose();
    onAddWorkspace?.();
  };

  const handleTeamMenuClose = () => {
    setTeamMenuAnchor(null);
  };

  const handleTeamSelect = (teamId: string) => {
    if (onTeamChange) {
      onTeamChange(teamId);
    }
    handleTeamMenuClose();
  };

  const handleLanguageClick = (event: React.MouseEvent<HTMLElement>) => {
    if (languages.length > 0) {
      setLanguageMenuAnchor(event.currentTarget);
    }
  };

  const handleLanguageMenuClose = () => {
    setLanguageMenuAnchor(null);
  };

  const handleLanguageSelect = (langCode: string) => {
    if (onLanguageChange) {
      onLanguageChange(langCode);
    }
    handleLanguageMenuClose();
  };

  const handleProfileMenuOpen = (event: React.MouseEvent<HTMLElement>) => {
    setProfileMenuAnchor(event.currentTarget);
  };

  const handleProfileMenuClose = () => {
    setProfileMenuAnchor(null);
  };

  const handleLogoutClick = () => {
    handleProfileMenuClose();
    onLogout?.();
    profile?.onClick?.();
  };

  const currentLanguage = languages.find((lang) => lang.code === language) || languages[0];

  const currentTeam = team || teams[0] || { id: 'team1', name: 'Team 1', plan: 'Free' };

  return (
    <StyledAppBar
      position="fixed"
      color="transparent"
      elevation={0}
      sx={{
        width: sidebarOpen
          ? `calc(100% - ${sidebarWidth}px)`
          : `calc(100% - ${sidebarCollapsedWidth}px)`,
        ml: sidebarOpen ? `${sidebarWidth}px` : `${sidebarCollapsedWidth}px`,
        transition: theme.transitions.create(['width', 'margin'], {
          easing: theme.transitions.easing.sharp,
          duration: sidebarOpen
            ? theme.transitions.duration.enteringScreen
            : theme.transitions.duration.leavingScreen,
        }),
      }}
    >
      <Toolbar
        sx={{
          minHeight: `${TOPBAR_HEIGHT.DEFAULT}px !important`,
          px: TOPBAR_DIMENSIONS.PADDING_X,
          justifyContent: 'space-between',
        }}
      >
        {/* Left Side - Team Selector */}
        <TeamSelector onClick={handleTeamClick}>
          <Box sx={{ mr: 1, flexShrink: 0, display: 'flex', alignItems: 'center' }}>
            <TeamMark team={currentTeam} size={TOPBAR_DIMENSIONS.TEAM_ICON_SIZE} />
          </Box>
          <Typography
            variant="body1"
            sx={{
              fontWeight: 500,
              mr: 1,
              color: theme.palette.text.primary,
              fontSize: TOPBAR_DIMENSIONS.TEAM_NAME_FONT_SIZE,
            }}
          >
            {currentTeam.name}
          </Typography>
          <PlanChip
            label={currentTeam.plan || 'Free'}
            size="small"
            sx={{ mr: 0.5 }}
          />
          {(teams.length > 0 || onAddWorkspace) && (
            <ArrowDropDownIcon
              sx={{
                fontSize: TOPBAR_DIMENSIONS.DROPDOWN_ICON_SIZE,
                color: theme.palette.text.secondary,
              }}
            />
          )}
        </TeamSelector>

        {/* Right Side - Actions */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
          {/* Search Button */}
          <SearchButton onClick={onSearchClick}>
            <SearchIcon
              sx={{
                fontSize: TOPBAR_DIMENSIONS.SEARCH_ICON_SIZE,
                color: theme.palette.text.secondary,
              }}
            />
            <Typography
              variant="body2"
              sx={{
                color: theme.palette.text.secondary,
                fontSize: '0.875rem',
                display: { xs: 'none', sm: 'block' },
              }}
            >
              {searchPlaceholder}
            </Typography>
            <Chip
              label={searchShortcut}
              size="small"
              sx={{
                height: TOPBAR_DIMENSIONS.SEARCH_CHIP_HEIGHT,
                fontSize: TOPBAR_DIMENSIONS.SEARCH_CHIP_FONT_SIZE,
                fontWeight: 500,
                backgroundColor:
                  theme.palette.mode === 'dark'
                    ? 'rgba(255, 255, 255, 0.06)'
                    : theme.palette.grey[100],
                color: theme.palette.text.secondary,
                border: `1px solid ${theme.palette.divider}`,
                '& .MuiChip-label': {
                  padding: theme.spacing(0, TOPBAR_DIMENSIONS.SEARCH_CHIP_PADDING),
                },
              }}
            />
          </SearchButton>

          {/* Language Selector */}
          <LanguageButton onClick={handleLanguageClick}>
            {currentLanguage?.flag || (
              <LanguageIcon
                sx={{
                  fontSize: TOPBAR_DIMENSIONS.LANGUAGE_ICON_SIZE,
                  color: theme.palette.text.secondary,
                }}
              />
            )}
          </LanguageButton>

          {/* Notification Buttons */}
          {notifications.length > 0 && (
            <>
              {notifications.map((notification) => {
                let IconComponent;
                if (notification.id === 'notifications') {
                  IconComponent = NotificationsIcon;
                } else if (notification.id === 'people') {
                  IconComponent = PeopleIcon;
                } else if (notification.id === 'flower') {
                  IconComponent = LocalFloristIcon;
                } else {
                  return null;
                }

                return (
                  <NotificationButton
                    key={notification.id}
                    onClick={() => {
                      if (onNotificationClick) {
                        onNotificationClick(notification.id);
                      } else if (notification.onClick) {
                        notification.onClick();
                      }
                    }}
                  >
                    <Badge
                      badgeContent={notification.count}
                      color="error"
                      max={99}
                      invisible={!notification.count || notification.count === 0}
                      sx={{
                        '& .MuiBadge-badge': {
                          fontSize: TOPBAR_DIMENSIONS.NOTIFICATION_BADGE_FONT_SIZE,
                          minWidth: TOPBAR_DIMENSIONS.NOTIFICATION_BADGE_MIN_WIDTH,
                          height: TOPBAR_DIMENSIONS.NOTIFICATION_BADGE_HEIGHT,
                          padding: `0 ${TOPBAR_DIMENSIONS.NOTIFICATION_BADGE_PADDING}px`,
                        },
                      }}
                    >
                      <IconComponent
                        sx={{
                          fontSize: TOPBAR_DIMENSIONS.NOTIFICATION_ICON_SIZE,
                          color: theme.palette.text.secondary,
                        }}
                      />
                    </Badge>
                  </NotificationButton>
                );
              })}
            </>
          )}

          <ToggleButtonGroup
            value={mode}
            exclusive
            size="small"
            aria-label="Theme"
            onChange={(_event, value: ColorMode | null) => {
              if (value !== null) setMode(value);
            }}
            sx={{
              border: `1px solid ${theme.palette.divider}`,
              borderRadius: `${Number(theme.shape.borderRadius)}px`,
              '& .MuiToggleButtonGroup-grouped': {
                border: 0,
                '&:not(:first-of-type)': {
                  borderRadius: 0,
                  borderLeft: `1px solid ${theme.palette.divider}`,
                },
                '&:first-of-type': {
                  borderTopLeftRadius: Number(theme.shape.borderRadius) - 1,
                  borderBottomLeftRadius: Number(theme.shape.borderRadius) - 1,
                },
                '&:last-of-type': {
                  borderTopRightRadius: Number(theme.shape.borderRadius) - 1,
                  borderBottomRightRadius: Number(theme.shape.borderRadius) - 1,
                },
              },
              '& .MuiToggleButton-root': {
                px: 1,
                py: 0.5,
                color: theme.palette.text.secondary,
                '&.Mui-selected': {
                  backgroundColor: alpha(theme.palette.primary.main, 0.14),
                  color: theme.palette.primary.main,
                  '&:hover': {
                    backgroundColor: alpha(theme.palette.primary.main, 0.2),
                  },
                },
              },
            }}
          >
            <ToggleButton value="light" aria-label="Light theme">
              <Tooltip title="Light theme" arrow>
                <span style={{ display: 'inline-flex' }}>
                  <LightModeOutlinedIcon sx={{ fontSize: TOPBAR_DIMENSIONS.LANGUAGE_ICON_SIZE }} />
                </span>
              </Tooltip>
            </ToggleButton>
            <ToggleButton value="dark" aria-label="Dark theme">
              <Tooltip title="Dark theme" arrow>
                <span style={{ display: 'inline-flex' }}>
                  <DarkModeOutlinedIcon sx={{ fontSize: TOPBAR_DIMENSIONS.LANGUAGE_ICON_SIZE }} />
                </span>
              </Tooltip>
            </ToggleButton>
          </ToggleButtonGroup>

          {/* Profile Avatar */}
          {profile && (
            <>
              <ProfileAvatar
                src={
                  profile.avatar && !avatarImgFailed ? profile.avatar : undefined
                }
                alt={profile.name || profile.email || 'Profile'}
                onClick={handleProfileMenuOpen}
                aria-controls={profileMenuAnchor ? 'account-menu' : undefined}
                aria-haspopup="true"
                aria-expanded={Boolean(profileMenuAnchor) ? 'true' : undefined}
                slotProps={{
                  img: {
                    onError: () => setAvatarImgFailed(true),
                  },
                }}
                sx={{
                  ml: notifications.length > 0 ? 0 : 0.5,
                }}
              >
                {getProfileMenuInitial(profile)}
              </ProfileAvatar>
              <Menu
                id="account-menu"
                anchorEl={profileMenuAnchor}
                open={Boolean(profileMenuAnchor)}
                onClose={handleProfileMenuClose}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                transformOrigin={{ vertical: 'top', horizontal: 'right' }}
                slotProps={{
                  paper: {
                    sx: { mt: 1, minWidth: 220 },
                  },
                }}
              >
                <Box sx={{ px: 2, py: 1.5, maxWidth: 280 }}>
                  <Typography variant="subtitle2" fontWeight={600} noWrap>
                    {profile.name || 'User'}
                  </Typography>
                  {profile.email ? (
                    <Typography variant="caption" color="text.secondary" noWrap display="block">
                      {profile.email}
                    </Typography>
                  ) : null}
                </Box>
                <Divider />
                <MenuItem onClick={handleLogoutClick}>
                  <ListItemIcon>
                    <LogoutIcon fontSize="small" />
                  </ListItemIcon>
                  <ListItemText primary="Log Out" />
                </MenuItem>
              </Menu>
            </>
          )}
        </Box>
      </Toolbar>

      {/* Team Selection Menu */}
      <Menu
        anchorEl={teamMenuAnchor}
        open={Boolean(teamMenuAnchor)}
        onClose={handleTeamMenuClose}
        anchorOrigin={{
          vertical: 'bottom',
          horizontal: 'left',
        }}
        transformOrigin={{
          vertical: 'top',
          horizontal: 'left',
        }}
        slotProps={{
          paper: {
            sx: {
              mt: 1,
              minWidth: 200,
            },
          },
        }}
      >
        {teams.map((teamOption) => (
          <MenuItem
            key={teamOption.id}
            onClick={() => handleTeamSelect(teamOption.id)}
            selected={currentTeam.id === teamOption.id}
          >
            <ListItemIcon sx={{ minWidth: 40 }}>
              <TeamMark team={teamOption} size={28} />
            </ListItemIcon>
            <ListItemText
              primary={teamOption.name}
              secondary={teamOption.plan}
              primaryTypographyProps={{
                fontSize: '0.875rem',
                fontWeight: currentTeam.id === teamOption.id ? 600 : 400,
              }}
              secondaryTypographyProps={{
                fontSize: '0.75rem',
              }}
            />
          </MenuItem>
        ))}
        {onAddWorkspace ? (
          <>
            {teams.length > 0 ? <Divider /> : null}
            <MenuItem onClick={handleAddWorkspaceClick}>
              <ListItemIcon sx={{ minWidth: 40 }}>
                <AddIcon fontSize="small" />
              </ListItemIcon>
              <ListItemText
                primary="Add Workspace"
                secondary="Workspace Profile"
                primaryTypographyProps={{ fontSize: '0.875rem', fontWeight: 500 }}
                secondaryTypographyProps={{ fontSize: '0.75rem' }}
              />
            </MenuItem>
          </>
        ) : null}
      </Menu>

      {/* Language Selection Menu */}
      <Menu
        anchorEl={languageMenuAnchor}
        open={Boolean(languageMenuAnchor)}
        onClose={handleLanguageMenuClose}
        anchorOrigin={{
          vertical: 'bottom',
          horizontal: 'right',
        }}
        transformOrigin={{
          vertical: 'top',
          horizontal: 'right',
        }}
        slotProps={{
          paper: {
            sx: {
              mt: 1,
              minWidth: 180,
            },
          },
        }}
      >
        {languages.map((lang) => (
          <MenuItem
            key={lang.code}
            onClick={() => handleLanguageSelect(lang.code)}
            selected={language === lang.code}
          >
            {lang.flag && (
              <ListItemIcon sx={{ minWidth: 36 }}>
                {lang.flag}
              </ListItemIcon>
            )}
            <ListItemText
              primary={lang.name}
              primaryTypographyProps={{
                fontSize: '0.875rem',
                fontWeight: language === lang.code ? 600 : 400,
              }}
            />
          </MenuItem>
        ))}
      </Menu>
    </StyledAppBar>
  );
}

