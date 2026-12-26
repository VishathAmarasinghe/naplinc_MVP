export const SETTINGS_BASE_PATH = '/settings';

export const DEFAULT_SETTINGS_PATH = `${SETTINGS_BASE_PATH}/account/my-profile`;

export type SettingsNavSectionId = 'account' | 'workspace';

export interface SettingsNavItemConfig {
  id: string;
  label: string;
  /** Path segments after `/settings/` (no leading slash). */
  segmentPath: string;
}

export interface SettingsNavSectionConfig {
  id: SettingsNavSectionId;
  /** Heading shown in the settings sub-navigation. */
  title: string;
  items: SettingsNavItemConfig[];
}

/**
 * Settings navigation derived from product requirements and `database_schema.md`
 * (workspaces, workspace_members, linkedin_accounts/pages, ai_voice_profiles,
 * kanban_columns, plans, subscriptions).
 */
export const SETTINGS_NAV_SECTIONS: SettingsNavSectionConfig[] = [
  {
    id: 'account',
    title: 'Account',
    items: [
      { id: 'my-profile', label: 'My Profile', segmentPath: 'account/my-profile' },
      { id: 'general', label: 'General', segmentPath: 'account/general' },
      { id: 'preferences', label: 'Preferences', segmentPath: 'account/preferences' },
      { id: 'applications', label: 'Applications', segmentPath: 'account/applications' },
      { id: 'security', label: 'Security', segmentPath: 'account/security' },
      { id: 'notifications', label: 'Notifications', segmentPath: 'account/notifications' },
    ],
  },
  {
    id: 'workspace',
    title: 'Workspace',
    items: [
      {
        id: 'workspace-profile',
        label: 'Workspace Profile',
        segmentPath: 'workspace/workspace-profile',
      },
      { id: 'members', label: 'Members', segmentPath: 'workspace/members' },
      { id: 'approvals', label: 'Approvals', segmentPath: 'workspace/approvals' },
      {
        id: 'connected-accounts',
        label: 'Connected Accounts',
        segmentPath: 'workspace/connected-accounts',
      },
      { id: 'language', label: 'Language', segmentPath: 'workspace/language' },
      { id: 'content-dna', label: 'Content DNA', segmentPath: 'workspace/content-dna' },
      {
        id: 'content-writing-style',
        label: 'Content Writing Style',
        segmentPath: 'workspace/content-writing-style',
      },
      {
        id: 'linkedin-writing-styles',
        label: 'LinkedIn Writing Styles',
        segmentPath: 'workspace/linkedin-writing-styles',
      },
      { id: 'brand-kits', label: 'Brand Kits', segmentPath: 'workspace/brand-kits' },
      {
        id: 'auto-plug-comments',
        label: 'Auto Plug-Comments',
        segmentPath: 'workspace/auto-plug-comments',
      },
      {
        id: 'billing-subscription',
        label: 'Billing & Subscription',
        segmentPath: 'workspace/billing-subscription',
      },
      { id: 'board-columns', label: 'Board & Columns', segmentPath: 'workspace/board-columns' },
      {
        id: 'ai-voice-profiles',
        label: 'AI Voice Profiles',
        segmentPath: 'workspace/ai-voice-profiles',
      },
    ],
  },
];

export function getSettingsHref(segmentPath: string): string {
  return `${SETTINGS_BASE_PATH}/${segmentPath}`;
}

export function getSettingsNavMeta(pathname: string): { currentLabel: string } | null {
  const normalized = pathname.replace(/\/$/, '');
  if (!normalized.startsWith(SETTINGS_BASE_PATH)) {
    return null;
  }

  const rest = normalized.slice(SETTINGS_BASE_PATH.length).replace(/^\//, '');
  if (!rest) {
    return null;
  }

  for (const section of SETTINGS_NAV_SECTIONS) {
    for (const item of section.items) {
      if (item.segmentPath === rest) {
        return { currentLabel: item.label };
      }
    }
  }

  return { currentLabel: rest };
}
