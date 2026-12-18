'use client';

import * as React from 'react';
import { IconButton, Tooltip, alpha, useTheme } from '@mui/material';
import PlaylistAddOutlinedIcon from '@mui/icons-material/PlaylistAddOutlined';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';

export type AddToBriefIconButtonProps = {
  inBrief: boolean;
  onClick: () => void;
  disabled?: boolean;
  size?: 'small' | 'medium';
};

export function AddToBriefIconButton({
  inBrief,
  onClick,
  disabled,
  size = 'small',
}: AddToBriefIconButtonProps) {
  const theme = useTheme();
  const label = inBrief ? 'Added to post brief' : 'Add to post brief';

  return (
    <Tooltip title={label} arrow placement="top">
      <span>
        <IconButton
          size={size}
          aria-label={label}
          disabled={disabled || inBrief}
          onClick={(e) => {
            e.stopPropagation();
            onClick();
          }}
          sx={{
            flexShrink: 0,
            color: inBrief ? 'success.main' : 'primary.main',
            bgcolor: inBrief
              ? alpha(theme.palette.success.main, 0.12)
              : alpha(theme.palette.primary.main, 0.08),
            '&:hover': {
              bgcolor: inBrief
                ? alpha(theme.palette.success.main, 0.18)
                : alpha(theme.palette.primary.main, 0.14),
            },
          }}
        >
          {inBrief ? (
            <CheckCircleOutlineIcon sx={{ fontSize: size === 'small' ? 18 : 20 }} />
          ) : (
            <PlaylistAddOutlinedIcon sx={{ fontSize: size === 'small' ? 18 : 20 }} />
          )}
        </IconButton>
      </span>
    </Tooltip>
  );
}
