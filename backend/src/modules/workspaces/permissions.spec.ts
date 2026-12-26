import assert from 'node:assert/strict';
import type { WorkspaceMemberRole } from '@prisma/client';
import { assignableRoles, can, type WorkspaceAction } from './permissions';

const ROLES: WorkspaceMemberRole[] = ['OWNER', 'ADMIN', 'CONTENT_MANAGER', 'TEAM_MEMBER', 'CLIENT'];

// Columns in the order of ROLES
const TABLE: Record<WorkspaceAction, boolean[]> = {
  'workspace.read': [true, true, true, true, true],
  'content.create': [true, true, true, true, false],
  'posts.read': [true, true, true, true, true],
  'posts.readAll': [true, true, true, true, false],
  'posts.create': [true, true, true, true, false],
  'posts.editAny': [true, true, true, false, false],
  'approval.override': [true, true, false, false, false],
  'brandKits.manage': [true, true, true, false, false],
  'connections.manage': [true, true, true, false, false],
  'members.invite': [true, true, true, false, false],
  'members.manage': [true, true, false, false, false],
  'workspace.manage': [true, true, false, false, false],
};

let checked = 0;
for (const [action, allowed] of Object.entries(TABLE) as [WorkspaceAction, boolean[]][]) {
  ROLES.forEach((role, i) => {
    assert.equal(can(role, action), allowed[i], `${role} ${action}`);
    checked += 1;
  });
}
assert.equal(checked, 60);

const BELOW_OWNER = ['ADMIN', 'CONTENT_MANAGER', 'TEAM_MEMBER', 'CLIENT'];
assert.deepEqual(assignableRoles('OWNER'), BELOW_OWNER);
assert.deepEqual(assignableRoles('ADMIN'), BELOW_OWNER);
assert.deepEqual(assignableRoles('CONTENT_MANAGER'), ['TEAM_MEMBER', 'CLIENT']);
assert.deepEqual(assignableRoles('TEAM_MEMBER'), []);
assert.deepEqual(assignableRoles('CLIENT'), []);

console.log('permissions.spec: ok');
