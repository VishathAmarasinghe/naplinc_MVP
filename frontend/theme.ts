import { alpha, createTheme } from '@mui/material/styles';
import type { Theme } from '@mui/material/styles';

/** Brand violet (logo / primary) */
export const brandPrimary = '#6044D2';

const shape = { borderRadius: 12 };

const typography = {
  fontFamily: [
    'Roboto',
    '-apple-system',
    'BlinkMacSystemFont',
    '"Segoe UI"',
    'Arial',
    'sans-serif',
  ].join(','),
};

const components = {
  /** Align helper / error text with the field edge (default theme indents ~14px). */
  MuiFormHelperText: {
    styleOverrides: {
      root: ({ theme }: { theme: Theme }) => ({
        marginLeft: 0,
        marginRight: 0,
        paddingLeft: 0,
        paddingRight: 0,
        marginTop: theme.spacing(0.5),
      }),
    },
  },
  MuiDrawer: {
    styleOverrides: {
      paper: ({ theme }: { theme: Theme }) => ({
        backgroundColor: theme.palette.background.paper,
        borderRight: `1px solid ${theme.palette.divider}`,
      }),
    },
  },
  MuiListItemButton: {
    styleOverrides: {
      root: ({ theme }: { theme: Theme }) => ({
        '&.Mui-selected': {
          backgroundColor: alpha(theme.palette.primary.main, 0.08),
          '&:hover': {
            backgroundColor: alpha(theme.palette.primary.main, 0.12),
          },
        },
      }),
    },
  },
};

/**
 * Naplinc palette aligned with the landing page (light / dark HSL tokens)
 * and primary anchored to brand #6044D2.
 */
export function createAppTheme(mode: 'light' | 'dark' = 'light') {
  return createTheme({
    palette:
      mode === 'light'
        ? {
            mode: 'light',
            primary: {
              main: brandPrimary,
              light: '#8B7AEB',
              dark: '#4A33A8',
              contrastText: '#FFFFFF',
            },
            secondary: {
              main: '#8066E9',
              light: '#A89AF5',
              dark: '#5A42C4',
              contrastText: '#FFFFFF',
            },
            error: {
              main: '#EF4444',
              contrastText: '#FFFFFF',
            },
            background: {
              default: '#F7F7F7',
              paper: '#FFFFFF',
            },
            text: {
              primary: '#21222C',
              secondary: '#686D7A',
            },
            divider: '#DCDDE5',
          }
        : {
            mode: 'dark',
            primary: {
              main: '#8066EB',
              light: '#A89AFF',
              dark: brandPrimary,
              contrastText: '#FFFFFF',
            },
            secondary: {
              main: '#9D8AF0',
              light: '#C4B8F7',
              dark: '#6B52D6',
              contrastText: '#11131D',
            },
            error: {
              main: '#F87171',
              contrastText: '#11131D',
            },
            background: {
              default: '#11131D',
              paper: '#181B25',
            },
            text: {
              primary: '#F2F2F2',
              secondary: '#8F95A3',
            },
            divider: '#252837',
          },
    shape,
    typography,
    components,
  });
}

const theme = createAppTheme('light');

export default theme;
