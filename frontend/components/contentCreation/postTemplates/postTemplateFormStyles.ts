import type { SxProps, Theme } from '@mui/material';

/** Match from-scratch: subtle corner radius on outlined inputs. */
export const POST_TEMPLATE_INPUT_SX: SxProps<Theme> = {
  '& .MuiOutlinedInput-root': {
    borderRadius: 1,
  },
};

export const POST_TEMPLATE_CONTENT_MAX_WIDTH = {
  xs: '100%',
  md: 'min(1180px, calc(100vw - 160px))',
  lg: 'min(1240px, calc(100vw - 168px))',
  xl: 'min(1380px, calc(100vw - 176px))',
} as const;
