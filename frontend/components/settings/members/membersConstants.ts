import type { AssignableMemberRole } from './members.types';

/** Same rules as `permissions.ts` in the backend, which has the last word. */
const ASSIGNABLE_ROLES: Record<string, AssignableMemberRole[]> = {
  OWNER: ['Admin', 'Content Manager', 'Team Member', 'Client'],
  ADMIN: ['Admin', 'Content Manager', 'Team Member', 'Client'],
  CONTENT_MANAGER: ['Team Member', 'Client'],
};

/** The roles someone with this role may give to others. */
export function assignableRoles(roleKey: string): AssignableMemberRole[] {
  return ASSIGNABLE_ROLES[roleKey] ?? [];
}

/** Who may change roles and deactivate members. */
export function canManageMembers(roleKey: string): boolean {
  return roleKey === 'OWNER' || roleKey === 'ADMIN';
}
