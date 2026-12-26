import type { WorkspaceMemberRole } from '@prisma/client';

const MANAGERS: WorkspaceMemberRole[] = ['OWNER', 'ADMIN'];
const EDITORS: WorkspaceMemberRole[] = [...MANAGERS, 'CONTENT_MANAGER'];
const WRITERS: WorkspaceMemberRole[] = [...EDITORS, 'TEAM_MEMBER'];
const EVERYONE: WorkspaceMemberRole[] = [...WRITERS, 'CLIENT'];

/** The one place that says which role may do what in a workspace. */
const ALLOWED = {
  'workspace.read': EVERYONE,
  'content.create': WRITERS,
  /** Clients read only what was sent to them, see posts/postVisibility.ts. */
  'posts.read': EVERYONE,
  'posts.readAll': WRITERS,
  'posts.create': WRITERS,
  'posts.editAny': EDITORS,
  /** Approve a post without asking its reviewers. */
  'approval.override': MANAGERS,
  'brandKits.manage': EDITORS,
  'connections.manage': EDITORS,
  'members.invite': EDITORS,
  'members.manage': MANAGERS,
  'workspace.manage': MANAGERS,
};

export type WorkspaceAction = keyof typeof ALLOWED;

const ASSIGNABLE: Record<WorkspaceMemberRole, WorkspaceMemberRole[]> = {
  OWNER: ['ADMIN', 'CONTENT_MANAGER', 'TEAM_MEMBER', 'CLIENT'],
  ADMIN: ['ADMIN', 'CONTENT_MANAGER', 'TEAM_MEMBER', 'CLIENT'],
  CONTENT_MANAGER: ['TEAM_MEMBER', 'CLIENT'],
  TEAM_MEMBER: [],
  CLIENT: [],
};

/** The roles this person may give to others. Nobody hands out more rights than they have. */
export function assignableRoles(actor: WorkspaceMemberRole): WorkspaceMemberRole[] {
  return ASSIGNABLE[actor];
}

export function can(role: WorkspaceMemberRole, action: WorkspaceAction): boolean {
  return ALLOWED[action].includes(role);
}
