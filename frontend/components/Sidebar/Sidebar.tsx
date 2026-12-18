'use client';

import React, { useState } from 'react';
import {
  Drawer,
  Box,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  IconButton,
  Typography,
  Collapse,
  Badge,
  Tooltip,
  Divider,
  useTheme,
  styled,
  CSSObject,
  Theme,
  Popover,
  Paper,
  MenuList,
  MenuItem as MuiMenuItem,
} from '@mui/material';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import { SidebarProps, MenuItem, MenuSubItem } from './types';
import { SIDEBAR_WIDTHS, SIDEBAR_DIMENSIONS } from '../../constants';

const openedMixin = (drawerWidth: number) => (theme: Theme): CSSObject => ({
  width: drawerWidth,
  transition: theme.transitions.create('width', {
    easing: theme.transitions.easing.sharp,
    duration: theme.transitions.duration.enteringScreen,
  }),
  overflowX: 'hidden',
  overflowY: 'auto',
});

const closedMixin = (collapsedDrawerWidth: number) => (theme: Theme): CSSObject => ({
  transition: theme.transitions.create('width', {
    easing: theme.transitions.easing.sharp,
    duration: theme.transitions.duration.leavingScreen,
  }),
  overflowX: 'hidden',
  overflowY: 'auto',
  width: collapsedDrawerWidth,
});

const StyledDrawer = styled(Drawer, {
  shouldForwardProp: (prop) => prop !== 'open' && prop !== 'drawerWidth' && prop !== 'collapsedDrawerWidth',
})<{
  open: boolean;
  drawerWidth: number;
  collapsedDrawerWidth: number;
}>(({ theme, open, drawerWidth, collapsedDrawerWidth }) => ({
  width: drawerWidth,
  flexShrink: 0,
  whiteSpace: 'nowrap',
  boxSizing: 'border-box',
  position: 'relative',
  height: '100%',
  overflow: 'visible',
  ...(open && {
    ...openedMixin(drawerWidth)(theme),
    '& .MuiDrawer-paper': {
      ...openedMixin(drawerWidth)(theme),
      position: 'relative',
      height: '100%',
      display: 'flex',
      flexDirection: 'column',
      '& > *:first-of-type': {
        overflow: 'visible !important',
        position: 'relative',
        zIndex: 2,
      },
    },
  }),
  ...(!open && {
    ...closedMixin(collapsedDrawerWidth)(theme),
    '& .MuiDrawer-paper': {
      ...closedMixin(collapsedDrawerWidth)(theme),
      position: 'relative',
      height: '100%',
      display: 'flex',
      flexDirection: 'column',
      '& > *:first-of-type': {
        overflow: 'visible !important',
        position: 'relative',
        zIndex: 2,
      },
    },
  }),
}));

const ToggleButton = styled(IconButton, {
  shouldForwardProp: (prop) => prop !== 'drawerOpen',
})<{ drawerOpen: boolean }>(({ theme, drawerOpen }) => ({
  position: 'absolute',
  right: -12,
  top: 16,
  zIndex: theme.zIndex.drawer + 10,
  backgroundColor: theme.palette.background.paper,
  border: `1px solid ${theme.palette.divider}`,
  boxShadow: theme.shadows[2],
  width: 24,
  height: 24,
  padding: 0,
  transition: theme.transitions.create(['right'], {
    easing: theme.transitions.easing.sharp,
    duration: theme.transitions.duration.enteringScreen,
  }),
  ...(drawerOpen && {
    right: -12,
  }),
  ...(!drawerOpen && {
    right: -12,
  }),
  '&:hover': {
    backgroundColor: theme.palette.action.hover,
    boxShadow: theme.shadows[4],
  },
}));

const DrawerHeader = styled('div', {
  shouldForwardProp: (prop) => prop !== 'headerCollapsed',
})<{ headerCollapsed?: boolean }>(({ theme, headerCollapsed }) => ({
  display: 'flex',
  alignItems: 'center',
  justifyContent: headerCollapsed ? 'center' : 'flex-start',
  padding: theme.spacing(
    SIDEBAR_DIMENSIONS.HEADER_PADDING.vertical,
    SIDEBAR_DIMENSIONS.HEADER_PADDING.horizontal
  ),
  minHeight: SIDEBAR_DIMENSIONS.HEADER_HEIGHT,
  position: 'relative',
  overflow: 'visible',
  zIndex: 1,
}));

const LogoContainer = styled(Box)(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  minWidth: SIDEBAR_DIMENSIONS.LOGO_SIZE,
  minHeight: SIDEBAR_DIMENSIONS.LOGO_SIZE,
  borderRadius: theme.shape.borderRadius,
  backgroundColor: theme.palette.primary.main,
  color: theme.palette.primary.contrastText,
  fontWeight: 'bold',
  fontSize: SIDEBAR_DIMENSIONS.LOGO_FONT_SIZE,
}));

const SectionHeader = styled(Typography)(({ theme }) => ({
  padding: theme.spacing(1.5, 2, 1, 2),
  fontSize: '0.75rem',
  fontWeight: 600,
  textTransform: 'uppercase',
  letterSpacing: '0.5px',
  color: theme.palette.text.secondary,
}));

const StyledListItemButton = styled(ListItemButton, {
  shouldForwardProp: (prop) => prop !== 'isActive' && prop !== 'hasSubItems' && prop !== 'isCollapsed',
})<{ isActive?: boolean; hasSubItems?: boolean; isCollapsed?: boolean }>(({ theme, isActive, hasSubItems, isCollapsed }) => ({
  minHeight: 48,
  borderRadius: theme.shape.borderRadius,
  margin: theme.spacing(0.5, 1),
  paddingLeft: isCollapsed ? theme.spacing(1.5) : theme.spacing(2),
  paddingRight: isCollapsed ? theme.spacing(1.5) : theme.spacing(2),
  justifyContent: isCollapsed ? 'center' : 'flex-start',
  '&:hover': {
    backgroundColor: theme.palette.action.hover,
  },
  ...(isActive && {
    backgroundColor: theme.palette.action.selected,
    '&:hover': {
      backgroundColor: theme.palette.action.selected,
    },
  }),
  ...(hasSubItems && !isCollapsed && {
    paddingRight: theme.spacing(1),
  }),
}));

const SubItemContainer = styled(Box)(({ theme }) => ({
  position: 'relative',
  marginLeft: theme.spacing(2),
  // Vertical line connecting parent to all sub-items
  '&::before': {
    content: '""',
    position: 'absolute',
    left: theme.spacing(1.5), // Positioned to align with parent icon area
    top: 0,
    bottom: 0,
    width: '1px',
    backgroundColor: theme.palette.divider,
    zIndex: 0,
  },
}));

const SubItemButton = styled(ListItemButton, {
  shouldForwardProp: (prop) => prop !== 'isActive',
})<{ isActive?: boolean }>(({ theme, isActive }) => ({
  minHeight: 40,
  paddingLeft: theme.spacing(6.5), // Increased to align with parent text starting position
  borderRadius: theme.shape.borderRadius,
  margin: theme.spacing(0.25, 1),
  position: 'relative',
  zIndex: 1,
  '&:hover': {
    backgroundColor: theme.palette.action.hover,
  },
  ...(isActive && {
    backgroundColor: theme.palette.action.selected,
    '&:hover': {
      backgroundColor: theme.palette.action.selected,
    },
  }),
}));

export default function Sidebar({
  sections,
  activeItemId,
  activeSubItemId,
  onItemClick,
  logo,
  brandName = 'Naplinc',
  open: controlledOpen,
  onOpenChange,
  expandedWidth = SIDEBAR_WIDTHS.EXPANDED,
  collapsedWidth = SIDEBAR_WIDTHS.COLLAPSED,
}: SidebarProps) {
  const theme = useTheme();
  const [internalOpen, setInternalOpen] = useState(true);
  const [expandedItems, setExpandedItems] = useState<Set<string>>(new Set());
  const [popoverAnchor, setPopoverAnchor] = useState<{ element: HTMLElement; item: MenuItem } | null>(null);

  // Use controlled state if provided, otherwise use internal state
  const open = controlledOpen !== undefined ? controlledOpen : internalOpen;

  // Use provided widths or fall back to constants
  const drawerWidth = expandedWidth;
  const collapsedDrawerWidth = collapsedWidth;

  const handleDrawerToggle = () => {
    const newOpen = !open;
    if (onOpenChange) {
      onOpenChange(newOpen);
    } else {
      setInternalOpen(newOpen);
    }
    if (open) {
      setExpandedItems(new Set());
    }
  };

  const handleItemClick = (item: MenuItem, event?: React.MouseEvent<HTMLElement>) => {
    if (!open && item.subItems && item.subItems.length > 0 && event) {
      // When collapsed, show popover for items with sub-items
      setPopoverAnchor({ element: event.currentTarget, item });
      return;
    }

    if (item.subItems && item.subItems.length > 0 && open) {
      const newExpanded = new Set(expandedItems);
      if (newExpanded.has(item.id)) {
        newExpanded.delete(item.id);
      } else {
        newExpanded.add(item.id);
      }
      setExpandedItems(newExpanded);
    }
    if (onItemClick && !item.subItems) {
      onItemClick(item.id);
    }
  };

  const handleSubItemClick = (item: MenuItem, subItem: MenuSubItem, event: React.MouseEvent) => {
    event.stopPropagation();
    setPopoverAnchor(null);
    if (onItemClick) {
      onItemClick(item.id, subItem.id);
    }
  };

  const handlePopoverClose = () => {
    setPopoverAnchor(null);
  };

  const renderMenuItem = (item: MenuItem) => {
    const isActive = activeItemId === item.id && !activeSubItemId;
    const hasSubItems = item.subItems && item.subItems.length > 0;
    const isExpanded = expandedItems.has(item.id);
    const hasActiveSubItem = item.subItems?.some((sub) => sub.id === activeSubItemId);

    const menuItemContent = (
      <StyledListItemButton
        isActive={isActive || hasActiveSubItem}
        hasSubItems={hasSubItems}
        isCollapsed={!open}
        onClick={(e) => handleItemClick(item, e)}
        selected={isActive || hasActiveSubItem}
      >
        <ListItemIcon
          sx={{
            minWidth: 0,
            justifyContent: 'center',
            mr: open ? 2 : 0,
            color: isActive || hasActiveSubItem 
              ? theme.palette.primary.main 
              : theme.palette.text.secondary,
            '& svg': {
              fontSize: '20px', // Reduced from default 24px
            },
          }}
        >
          {item.badge && !open ? (
            <Badge
              badgeContent={item.badge}
              color={item.badgeColor || 'error'}
            >
              {item.icon}
            </Badge>
          ) : (
            item.icon
          )}
        </ListItemIcon>
        {open && (
          <>
            <ListItemText
              primary={item.title}
              primaryTypographyProps={{
                fontSize: '0.875rem',
                fontWeight: isActive || hasActiveSubItem ? 600 : 400,
                color: isActive || hasActiveSubItem 
                  ? theme.palette.primary.main 
                  : theme.palette.text.secondary,
              }}
            />
            {item.badge && (
              <Badge
                badgeContent={item.badge}
                color={item.badgeColor || 'error'}
                sx={{ mr: hasSubItems ? 1 : 0 }}
              />
            )}
            {hasSubItems && (
              <Box sx={{ ml: 'auto', display: 'flex', alignItems: 'center' }}>
                {isExpanded ? (
                  <ExpandLessIcon sx={{ fontSize: 20, color: 'text.secondary' }} />
                ) : (
                  <ExpandMoreIcon sx={{ fontSize: 20, color: 'text.secondary' }} />
                )}
              </Box>
            )}
          </>
        )}
      </StyledListItemButton>
    );

    return (
      <React.Fragment key={item.id}>
        <ListItem disablePadding sx={{ display: 'block' }}>
          {open ? (
            menuItemContent
          ) : (
            <Tooltip title={item.title} placement="right" arrow>
              {menuItemContent}
            </Tooltip>
          )}
        </ListItem>
        {hasSubItems && open && (
          <Collapse in={isExpanded} timeout="auto" unmountOnExit>
            <SubItemContainer>
              <List component="div" disablePadding>
                {item.subItems?.map((subItem) => {
                  const isSubItemActive = activeSubItemId === subItem.id;
                  return (
                    <ListItem key={subItem.id} disablePadding sx={{ display: 'block' }}>
                      <SubItemButton
                        isActive={isSubItemActive}
                        onClick={(e) => handleSubItemClick(item, subItem, e)}
                        selected={isSubItemActive}
                      >
                        {subItem.icon && (
                          <ListItemIcon
                            sx={{
                              minWidth: 0,
                              justifyContent: 'center',
                              mr: 2,
                              color: isSubItemActive 
                                ? theme.palette.primary.main 
                                : theme.palette.text.secondary,
                              '& svg': {
                                fontSize: '18px', // Reduced from default 24px
                              },
                            }}
                          >
                            {subItem.icon}
                          </ListItemIcon>
                        )}
                        <ListItemText
                          primary={subItem.title}
                          primaryTypographyProps={{
                            fontSize: '0.875rem',
                            fontWeight: isSubItemActive ? 600 : 400,
                            color: isSubItemActive 
                              ? theme.palette.primary.main 
                              : theme.palette.text.secondary,
                          }}
                        />
                      </SubItemButton>
                    </ListItem>
                  );
                })}
              </List>
            </SubItemContainer>
          </Collapse>
        )}
      </React.Fragment>
    );
  };

  return (
    <>
      <Box sx={{ position: 'relative', height: '100%', display: 'flex', overflow: 'visible' }}>
        <StyledDrawer
          variant="permanent"
          open={open}
          drawerWidth={drawerWidth}
          collapsedDrawerWidth={collapsedDrawerWidth}
        >
          <DrawerHeader headerCollapsed={!open}>
            {open ? (
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 1.25,
                  minWidth: 0,
                  overflow: 'hidden',
                }}
              >
                {logo || (
                  <LogoContainer>
                    <Typography variant="h6" component="div" sx={{ fontWeight: 'bold' }}>
                      M
                    </Typography>
                  </LogoContainer>
                )}
                <Typography
                  variant="subtitle1"
                  component="span"
                  sx={{
                    fontWeight: 700,
                    color: 'text.primary',
                    fontSize: '1.15rem',
                    // letterSpacing: '-0.02em',
                    lineHeight: 1.2,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {brandName}
                </Typography>
              </Box>
            ) : (
              <Box sx={{ display: 'flex', justifyContent: 'center', width: '100%' }}>
                {logo || (
                  <LogoContainer>
                    <Typography variant="h6" component="div" sx={{ fontWeight: 'bold' }}>
                      M
                    </Typography>
                  </LogoContainer>
                )}
              </Box>
            )}
          </DrawerHeader>
          <Divider />
          <Box sx={{ overflow: 'auto', flexGrow: 1 }}>
            {sections.map((section, sectionIndex) => (
              <React.Fragment key={section.id}>
                {open && <SectionHeader>{section.title}</SectionHeader>}
                <List>
                  {section.items.map((item) => renderMenuItem(item))}
                </List>
                {sectionIndex < sections.length - 1 && <Divider sx={{ my: 1 }} />}
              </React.Fragment>
            ))}
          </Box>
        </StyledDrawer>
        <ToggleButton drawerOpen={open} onClick={handleDrawerToggle} aria-label="toggle sidebar">
          {open ? <ChevronLeftIcon sx={{ fontSize: 14 }} /> : <ChevronRightIcon sx={{ fontSize: 16 }} />}
        </ToggleButton>
      </Box>

      {/* Popover for sub-items when collapsed - rendered outside sidebar */}
      <Popover
        open={Boolean(popoverAnchor) && !open}
        anchorEl={popoverAnchor?.element}
        onClose={handlePopoverClose}
        anchorOrigin={{
          vertical: 'top',
          horizontal: 'right',
        }}
        transformOrigin={{
          vertical: 'top',
          horizontal: 'left',
        }}
        slotProps={{
          paper: {
            sx: {
              mt: 0.5,
              ml: 0.5,
              minWidth: 200,
              maxWidth: 280,
              boxShadow: 3,
            },
          },
          root: {
            style: {
              zIndex: theme.zIndex.drawer + 5,
            },
          },
        }}
        disablePortal={false}
        container={() => document.body}
        sx={{
          '& .MuiPopover-paper': {
            marginLeft: '8px',
          },
        }}
      >
        <Paper>
          <MenuList>
            {popoverAnchor?.item.subItems?.map((subItem) => {
              const isSubItemActive = activeSubItemId === subItem.id;
              return (
                <MuiMenuItem
                  key={subItem.id}
                  selected={isSubItemActive}
                  onClick={(e) => handleSubItemClick(popoverAnchor.item, subItem, e)}
                  sx={{
                    py: 1,
                    px: 2,
                    '&.Mui-selected': {
                      backgroundColor: theme.palette.action.selected,
                      '&:hover': {
                        backgroundColor: theme.palette.action.selected,
                      },
                    },
                  }}
                >
                  {subItem.icon && (
                    <ListItemIcon 
                      sx={{ 
                        minWidth: 36, 
                        color: isSubItemActive 
                          ? theme.palette.primary.main 
                          : theme.palette.text.secondary,
                        '& svg': {
                          fontSize: '18px', // Reduced from default 24px
                        },
                      }}
                    >
                      {subItem.icon}
                    </ListItemIcon>
                  )}
                  <ListItemText
                    primary={subItem.title}
                    primaryTypographyProps={{
                      fontSize: '0.875rem',
                      fontWeight: isSubItemActive ? 600 : 400,
                      color: isSubItemActive 
                        ? theme.palette.primary.main 
                        : theme.palette.text.secondary,
                    }}
                  />
                </MuiMenuItem>
              );
            })}
          </MenuList>
        </Paper>
      </Popover>
    </>
  );
}

