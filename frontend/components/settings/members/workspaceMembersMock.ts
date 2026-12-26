import type { Member, WorkspaceOption } from './members.types';

export const MEMBERS_WORKSPACE_OPTIONS: WorkspaceOption[] = [
  { id: 'a1b2c3d4-e5f6-47a8-9bcd-ef0123456789', name: 'Personal Brand', roleKey: 'OWNER' },
  { id: 'b2c3d4e5-f6a7-48b9-acde-f12345678901', name: 'Client Growth Team', roleKey: 'OWNER' },
  { id: 'c3d4e5f6-a7b8-49c0-bdef-012345678901', name: 'Enterprise Sales', roleKey: 'OWNER' },
];

export const DEFAULT_CURRENT_WORKSPACE_ID = MEMBERS_WORKSPACE_OPTIONS[0].id;

export const INITIAL_MEMBERS_BY_WORKSPACE: Record<string, Member[]> = {
  'a1b2c3d4-e5f6-47a8-9bcd-ef0123456789': [
    {
      id: 'm-1',
      name: 'Alex Rivera',
      email: 'alex.rivera@example.com',
      joinedAtLabel: 'January 12, 2024',
      role: 'Owner',
      state: 'active',
    },
    {
      id: 'm-2',
      name: 'Jordan Lee',
      email: 'jordan.lee@example.com',
      joinedAtLabel: 'February 3, 2025',
      role: 'Admin',
      state: 'active',
    },
    {
      id: 'm-3',
      name: 'Sam Patel',
      email: 'sam.patel@example.com',
      joinedAtLabel: '—',
      role: 'Team Member',
      state: 'invited',
    },
  ],
  'b2c3d4e5-f6a7-48b9-acde-f12345678901': [
    {
      id: 'm-4',
      name: 'Taylor Morgan',
      email: 'taylor.morgan@example.com',
      joinedAtLabel: 'March 3, 2025',
      role: 'Admin',
      state: 'active',
    },
    {
      id: 'm-5',
      name: 'Riley Chen',
      email: 'riley.chen@example.com',
      joinedAtLabel: 'March 18, 2025',
      role: 'Content Manager',
      state: 'active',
    },
    {
      id: 'm-6',
      name: 'Casey Brooks',
      email: 'casey.brooks@example.com',
      joinedAtLabel: 'April 1, 2025',
      role: 'Client',
      state: 'declined',
    },
  ],
  'c3d4e5f6-a7b8-49c0-bdef-012345678901': [
    {
      id: 'm-7',
      name: 'Morgan Wells',
      email: 'morgan.wells@example.com',
      joinedAtLabel: 'November 8, 2024',
      role: 'Owner',
      state: 'active',
    },
    {
      id: 'm-8',
      name: 'Jamie Ortiz',
      email: 'jamie.ortiz@example.com',
      joinedAtLabel: '—',
      role: 'Admin',
      state: 'invited',
    },
  ],
};
