import type { WorkspaceMemberRole } from '@prisma/client';

const MANAGERS: WorkspaceMemberRole[] = ['OWNER', 'ADMIN'];
const EDITORS: WorkspaceMemberRole[] = [...MANAGERS, 'CONTENT_MANAGER'];
const WRITERS: WorkspaceMemberRole[] = [...EDITORS, 'TEAM_MEMBER'];
const EVERYONE: WorkspaceMemberRole[] = [...WRITERS, 'CLIENT'];

/** The one place that says which role may do what in a workspace. */
const ALLOWED = {
  'workspace.read': EVERYONE,
  'content.create': WRITERS,
  'brandKits.manage': EDITORS,
  'connections.manage': EDITORS,
  'members.invite': EDITORS,
  'members.manage': MANAGERS,
  'workspace.manage': MANAGERS,
};

export type WorkspaceAction = keyof typeof ALLOWED;

export function can(role: WorkspaceMemberRole, action: WorkspaceAction): boolean {
  return ALLOWED[action].includes(role);
}
