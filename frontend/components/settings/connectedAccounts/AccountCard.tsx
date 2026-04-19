'use client';

import { useState } from 'react';
import {
  Avatar,
  Box,
  IconButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Paper,
  Typography,
} from '@mui/material';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import RefreshIcon from '@mui/icons-material/Refresh';

interface AccountCardProps {
  name: string;
  headline: string;
  avatarUrl?: string;
  onRemove: () => void;
  onReconnect: () => void;
}

export function AccountCard({ name, headline, avatarUrl, onRemove, onReconnect }: AccountCardProps) {
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const open = Boolean(anchorEl);

  const handleClose = () => setAnchorEl(null);

  return (
    <Paper
      variant="outlined"
      sx={{
        p: 2,
        borderRadius: 1,
        display: 'flex',
        alignItems: 'center',
        gap: 2,
        transition: (theme) =>
          theme.transitions.create(['background-color', 'border-color'], { duration: theme.transitions.duration.shorter }),
        '&:hover': {
          backgroundColor: 'action.hover',
          boxShadow: 1,
        },
      }}
    >
      <Avatar src={avatarUrl} alt={name} variant="rounded" sx={{ width: 48, height: 48, flexShrink: 0 }}>
        {name.charAt(0).toUpperCase()}
      </Avatar>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="body2" fontWeight={600} noWrap>
          {name}
        </Typography>
        <Typography variant="caption" color="text.secondary" noWrap display="block">
          {headline}
        </Typography>
      </Box>
      <IconButton
        aria-label={`Actions for ${name}`}
        size="small"
        onClick={(e) => setAnchorEl(e.currentTarget)}
        sx={{ flexShrink: 0 }}
      >
        <MoreVertIcon fontSize="small" />
      </IconButton>
      <Menu
        anchorEl={anchorEl}
        open={open}
        onClose={handleClose}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        <MenuItem
          onClick={() => {
            handleClose();
            onReconnect();
          }}
        >
          <ListItemIcon>
            <RefreshIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText primary="Reconnect Account" primaryTypographyProps={{ variant: 'body2' }} />
        </MenuItem>
        <MenuItem
          onClick={() => {
            handleClose();
            onRemove();
          }}
          sx={{ color: 'error.main' }}
        >
          <ListItemIcon>
            <DeleteOutlineIcon fontSize="small" color="error" />
          </ListItemIcon>
          <ListItemText primary="Remove Account" primaryTypographyProps={{ variant: 'body2' }} />
        </MenuItem>
      </Menu>
    </Paper>
  );
}
