'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { APIService } from '@/services/api';
import type { MemberRowDto } from '@/services/workspaceService';
import { workspaceService } from '@/services/workspaceService';
import { useAppSelector } from '@/store/hooks';
import { selectAuth } from '@/store/slices/auth';
import { assignableRoles, canManageMembers } from './membersConstants';
import { DeactivateMemberDialog } from './DeactivateMemberDialog';
import { InviteMembersSection } from './InviteMembersSection';
import { MembersTable } from './MembersTable';
import type { AssignableMemberRole, Member, WorkspaceOption } from './members.types';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Spinner } from '@/components/ui/spinner';

function rowToMember(row: MemberRowDto): Member {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    joinedAtLabel: row.joinedAtLabel,
    role: row.role as Member['role'],
    state: row.state,
  };
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function MembersPage() {
  const { showSuccess, showError } = useToast();
  const { user } = useAppSelector(selectAuth);

  const [membersByWorkspace, setMembersByWorkspace] = useState<Record<string, Member[]>>({});
  const [membersLoading, setMembersLoading] = useState(false);
  const [inviteSending, setInviteSending] = useState(false);
  const [deactivateSubmitting, setDeactivateSubmitting] = useState(false);

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<AssignableMemberRole>('Team Member');
  const [inviteWorkspaceId, setInviteWorkspaceId] = useState('');

  const [expandedWsId, setExpandedWsId] = useState<string | false>(false);

  const [deactivateMember, setDeactivateMember] = useState<Member | null>(null);
  const [deactivateWorkspaceId, setDeactivateWorkspaceId] = useState<string | null>(null);

  const workspaceOptions = useMemo<WorkspaceOption[]>(() => {
    const w = user?.workspaces;
    if (!Array.isArray(w)) return [];
    return w.map((ws: WorkspaceOption) => ({ id: ws.id, name: ws.name, roleKey: ws.roleKey }));
  }, [user?.workspaces]);

  const inviteWorkspaces = useMemo(
    () => workspaceOptions.filter((ws) => assignableRoles(ws.roleKey).length > 0),
    [workspaceOptions],
  );
  const inviteWorkspace =
    inviteWorkspaces.find((ws) => ws.id === inviteWorkspaceId) ?? inviteWorkspaces[0];
  const inviteRoles = assignableRoles(inviteWorkspace?.roleKey ?? '');
  const allowedInviteRole = inviteRoles.includes(inviteRole) ? inviteRole : 'Team Member';

  useEffect(() => {
    const w = inviteWorkspaces;
    if (!w.length) {
      setInviteWorkspaceId('');
      return;
    }
    setInviteWorkspaceId((prev) => {
      if (prev && w.some((x) => x.id === prev)) return prev;
      const active = user?.activeWorkspaceId;
      if (active && w.some((x) => x.id === active)) return active;
      return w[0].id;
    });
  }, [inviteWorkspaces, user?.activeWorkspaceId]);

  useEffect(() => {
    if (user?.activeWorkspaceId) {
      setExpandedWsId(user.activeWorkspaceId);
    }
  }, [user?.activeWorkspaceId]);

  useEffect(() => {
    const ws = user?.workspaces as { id: string }[] | undefined;
    if (!ws?.length) {
      setMembersByWorkspace({});
      return;
    }

    let cancelled = false;
    setMembersLoading(true);

    void (async () => {
      try {
        const entries = await Promise.all(
          ws.map(async (w) => {
            const { members } = await workspaceService.getMembers(w.id);
            return [w.id, members.map(rowToMember)] as const;
          }),
        );
        if (!cancelled) {
          setMembersByWorkspace(Object.fromEntries(entries));
        }
      } catch (e: unknown) {
        if (!cancelled) {
          showError(APIService.getErrorMessage(e));
        }
      } finally {
        if (!cancelled) {
          setMembersLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user?.workspaces, showError]);

  const handleSendInvite = useCallback(async () => {
    const trimmed = inviteEmail.trim();
    if (!isValidEmail(trimmed)) {
      showError('Enter a valid email address.');
      return;
    }
    if (!inviteWorkspaceId) {
      showError('Select a workspace.');
      return;
    }

    setInviteSending(true);
    try {
      const { members } = await workspaceService.sendInvite(inviteWorkspaceId, {
        email: trimmed.toLowerCase(),
        role: allowedInviteRole,
      });
      setMembersByWorkspace((prev) => ({
        ...prev,
        [inviteWorkspaceId]: members.map(rowToMember),
      }));
      setInviteEmail('');
      showSuccess('Invite sent. The recipient receives an email with a link to join.');
    } catch (e: unknown) {
      showError(APIService.getErrorMessage(e));
    } finally {
      setInviteSending(false);
    }
  }, [inviteEmail, allowedInviteRole, inviteWorkspaceId, showError, showSuccess]);

  const handleDeactivateRequest = useCallback((workspaceId: string, member: Member) => {
    setDeactivateWorkspaceId(workspaceId);
    setDeactivateMember(member);
  }, []);

  const closeDeactivate = useCallback(() => {
    setDeactivateMember(null);
    setDeactivateWorkspaceId(null);
  }, []);

  const confirmDeactivate = useCallback(async () => {
    if (!deactivateMember || !deactivateWorkspaceId) {
      return;
    }
    const wsId = deactivateWorkspaceId;
    const memberId = deactivateMember.id;

    setDeactivateSubmitting(true);
    try {
      const { members } = await workspaceService.deactivateMember(wsId, memberId);
      setMembersByWorkspace((prev) => ({ ...prev, [wsId]: members.map(rowToMember) }));
      showSuccess(
        deactivateMember.state === 'invited'
          ? 'Invitation updated to Declined.'
          : 'Member deactivated.',
      );
      closeDeactivate();
    } catch (e: unknown) {
      showError(APIService.getErrorMessage(e));
    } finally {
      setDeactivateSubmitting(false);
    }
  }, [deactivateMember, deactivateWorkspaceId, showSuccess, showError, closeDeactivate]);

  const handleRoleChange = useCallback(
    async (workspaceId: string, memberId: string, role: AssignableMemberRole) => {
      try {
        const { members } = await workspaceService.updateMemberRole(workspaceId, memberId, role);
        setMembersByWorkspace((prev) => ({ ...prev, [workspaceId]: members.map(rowToMember) }));
        showSuccess('Role updated.');
      } catch (e: unknown) {
        showError(APIService.getErrorMessage(e));
      }
    },
    [showSuccess, showError],
  );

  const accordions = useMemo(
    () =>
      workspaceOptions.map((ws) => ({
        workspace: ws,
        members: membersByWorkspace[ws.id] ?? [],
      })),
    [workspaceOptions, membersByWorkspace],
  );

  return (
    <div>
      <h6 className="text-lg tracking-tight font-semibold">Members</h6>
      <p className="text-sm text-muted-foreground mb-6">
        Review who has access to each workspace, send invites, and adjust roles.
      </p>

      {workspaceOptions.length === 0 ? (
        <p className="text-sm text-muted-foreground mb-6">
          You do not have any workspaces yet. After you sign in, a default workspace is created
          automatically.
        </p>
      ) : inviteWorkspace ? (
        <InviteMembersSection
          workspaces={inviteWorkspaces}
          roles={inviteRoles}
          email={inviteEmail}
          role={allowedInviteRole}
          workspaceId={inviteWorkspace.id}
          onEmailChange={setInviteEmail}
          onRoleChange={setInviteRole}
          onWorkspaceChange={setInviteWorkspaceId}
          onSendInvite={() => {
            void handleSendInvite();
          }}
          isSubmitting={inviteSending}
        />
      ) : null}

      <h6 className="text-base font-semibold mb-3">Members By Workspace</h6>

      {membersLoading && workspaceOptions.length > 0 ? (
        <div className="flex justify-center py-8">
          <Spinner className="size-8" />
        </div>
      ) : (
        <Accordion
          value={expandedWsId ? [expandedWsId] : []}
          onValueChange={(value) => setExpandedWsId((value[0] as string | undefined) ?? false)}
          className="gap-3"
        >
          {accordions.map(({ workspace, members }) => (
            <AccordionItem
              key={workspace.id}
              value={workspace.id}
              className="rounded-xl border px-4 not-last:border-b"
            >
              <AccordionTrigger className="items-center">
                <span className="flex min-w-0 flex-col pr-2">
                  <span className="truncate text-base font-semibold" title={workspace.name}>
                    {workspace.name}
                  </span>
                  <span className="font-mono text-xs font-normal break-all text-muted-foreground">
                    Workspace Id: {workspace.id}
                  </span>
                </span>
              </AccordionTrigger>
              <AccordionContent>
                <MembersTable
                  members={members}
                  roles={assignableRoles(workspace.roleKey)}
                  canManage={canManageMembers(workspace.roleKey)}
                  onDeactivateRequest={(member) => handleDeactivateRequest(workspace.id, member)}
                  onRoleChange={(memberId, role) => {
                    void handleRoleChange(workspace.id, memberId, role);
                  }}
                />
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      )}

      <DeactivateMemberDialog
        open={Boolean(deactivateMember)}
        member={deactivateMember}
        onClose={closeDeactivate}
        confirmLoading={deactivateSubmitting}
        onConfirm={() => {
          void confirmDeactivate();
        }}
      />
    </div>
  );
}
