/**
 * Shadcn HSL token triplets — aligned with `frontend/app/globals.css`
 * (`.naplinc-agent2-stream-tokens-light` / `-dark`).
 */
export type AppThemeTokens = Record<string, string>;

export const appTokensLight: AppThemeTokens = {
  background: '0 0% 97%',
  foreground: '235 18% 15%',
  card: '0 0% 100%',
  'card-foreground': '235 18% 15%',
  popover: '0 0% 100%',
  'popover-foreground': '235 18% 15%',
  primary: '252 61% 55%',
  'primary-foreground': '0 0% 100%',
  secondary: '240 5% 96%',
  'secondary-foreground': '235 18% 15%',
  muted: '240 5% 96%',
  'muted-foreground': '220 8% 44%',
  accent: '252 45% 96%',
  'accent-foreground': '252 55% 32%',
  destructive: '0 84% 60%',
  'destructive-foreground': '0 0% 98%',
  border: '230 12% 88%',
  input: '230 12% 88%',
  ring: '252 61% 55%',
  sidebar: '0 0% 100%',
  'sidebar-foreground': '235 18% 15%',
  'sidebar-primary': '252 61% 55%',
  'sidebar-primary-foreground': '0 0% 100%',
  'sidebar-accent': '252 45% 96%',
  'sidebar-accent-foreground': '252 55% 32%',
  'sidebar-border': '230 12% 88%',
  'sidebar-ring': '252 61% 55%',
};

export const appTokensDark: AppThemeTokens = {
  background: '228 18% 13%',
  foreground: '0 0% 95%',
  card: '228 16% 16%',
  'card-foreground': '0 0% 95%',
  popover: '228 16% 16%',
  'popover-foreground': '0 0% 95%',
  primary: '255 79% 66%',
  'primary-foreground': '0 0% 100%',
  secondary: '228 14% 20%',
  'secondary-foreground': '0 0% 95%',
  muted: '228 14% 20%',
  'muted-foreground': '220 10% 65%',
  accent: '255 35% 24%',
  'accent-foreground': '255 85% 92%',
  destructive: '0 62% 50%',
  'destructive-foreground': '0 0% 98%',
  border: '228 14% 24%',
  input: '228 14% 24%',
  ring: '255 79% 66%',
  sidebar: '228 16% 16%',
  'sidebar-foreground': '0 0% 95%',
  'sidebar-primary': '255 79% 66%',
  'sidebar-primary-foreground': '0 0% 100%',
  'sidebar-accent': '255 35% 24%',
  'sidebar-accent-foreground': '255 85% 92%',
  'sidebar-border': '228 14% 24%',
  'sidebar-ring': '255 79% 66%',
};

/** Apply tokens to a DOM element (e.g. for isolated preview islands). */
export function applyAppTokens(element: HTMLElement, mode: 'light' | 'dark'): void {
  const tokens = mode === 'light' ? appTokensLight : appTokensDark;
  for (const [key, value] of Object.entries(tokens)) {
    element.style.setProperty(`--${key}`, value);
  }
}
