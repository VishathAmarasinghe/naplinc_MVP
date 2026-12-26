export type MemberState = 'active' | 'invited' | 'declined' | 'inactive';

/** Assignable roles for invites and role changes (Owner is display-only for the primary account). */
export type AssignableMemberRole = 'Admin' | 'Client' | 'Team Member' | 'Content Manager';

export type MemberRole = AssignableMemberRole | 'Owner';

export interface Member {
  id: string;
  name: string;
  email: string;
  joinedAtLabel: string;
  role: MemberRole;
  state: MemberState;
}

export interface WorkspaceOption {
  id: string;
  name: string;
  /** The signed-in person's role in this workspace. */
  roleKey: string;
}
