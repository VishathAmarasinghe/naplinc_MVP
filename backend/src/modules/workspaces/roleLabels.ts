import type { WorkspaceMemberRole } from '@prisma/client';

export const ROLE_LABEL: Record<WorkspaceMemberRole, string> = {
  OWNER: 'Owner',
  ADMIN: 'Admin',
  CLIENT: 'Client',
  TEAM_MEMBER: 'Team Member',
  CONTENT_MANAGER: 'Content Manager',
};
