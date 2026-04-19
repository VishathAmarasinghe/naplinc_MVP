'use client';

import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  CircularProgress,
  Stack,
  Typography,
} from '@mui/material';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { APIService } from '@/services/api';
import type { MemberRowDto } from '@/services/workspaceService';
import { workspaceService } from '@/services/workspaceService';
import { useAppSelector } from '@/store/hooks';
import { selectAuth } from '@/store/slices/auth';
import { ASSIGNABLE_ROLES } from './membersConstants';
import { DeactivateMemberDialog } from './DeactivateMemberDialog';
import { InviteMembersSection } from './InviteMembersSection';
import { MembersTable } from './MembersTable';
import type { AssignableMemberRole, Member, WorkspaceOption } from './members.types';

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
  const [inviteRole, setInviteRole] = useState<AssignableMemberRole>(ASSIGNABLE_ROLES[2]);
  const [inviteWorkspaceId, setInviteWorkspaceId] = useState('');

  const [expandedWsId, setExpandedWsId] = useState<string | false>(false);

  const [deactivateMember, setDeactivateMember] = useState<Member | null>(null);
  const [deactivateWorkspaceId, setDeactivateWorkspaceId] = useState<string | null>(null);

  const workspaceOptions = useMemo<WorkspaceOption[]>(() => {
    const w = user?.workspaces;
    if (!Array.isArray(w)) return [];
    return w.map((ws: { id: string; name: string }) => ({ id: ws.id, name: ws.name }));
  }, [user?.workspaces]);

  useEffect(() => {
    const w = user?.workspaces as WorkspaceOption[] | undefined;
    if (!w?.length) {
      setInviteWorkspaceId('');
      return;
    }
    setInviteWorkspaceId((prev) => {
      if (prev && w.some((x) => x.id === prev)) return prev;
      const active = user?.activeWorkspaceId;
      if (active && w.some((x) => x.id === active)) return active;
      return w[0].id;
    });
  }, [user?.workspaces, user?.activeWorkspaceId]);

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
          })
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
        role: inviteRole,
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
  }, [inviteEmail, inviteRole, inviteWorkspaceId, showError, showSuccess]);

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
        deactivateMember.state === 'invited' ? 'Invitation updated to Declined.' : 'Member deactivated.'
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
    [showSuccess, showError]
  );

  const accordions = useMemo(
    () =>
      workspaceOptions.map((ws) => ({
        workspace: ws,
        members: membersByWorkspace[ws.id] ?? [],
      })),
    [workspaceOptions, membersByWorkspace]
  );

  return (
    <Box>
      <Typography variant="h6" sx={{ fontWeight: 700, mb: 0.5 }}>
        Members
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
        Review who has access to each workspace, send invites, and adjust roles.
      </Typography>

      {workspaceOptions.length === 0 ? (
        <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
          You do not have any workspaces yet. After you sign in, a default workspace is created automatically.
        </Typography>
      ) : (
        <InviteMembersSection
          workspaces={workspaceOptions}
          email={inviteEmail}
          role={inviteRole}
          workspaceId={inviteWorkspaceId || workspaceOptions[0].id}
          onEmailChange={setInviteEmail}
          onRoleChange={setInviteRole}
          onWorkspaceChange={setInviteWorkspaceId}
          onSendInvite={() => {
            void handleSendInvite();
          }}
          isSubmitting={inviteSending}
        />
      )}

      <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1.5 }}>
        Members By Workspace
      </Typography>

      {membersLoading && workspaceOptions.length > 0 ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
          <CircularProgress size={32} />
        </Box>
      ) : (
        <Stack spacing={0}>
          {accordions.map(({ workspace, members }) => (
            <Accordion
              key={workspace.id}
              expanded={expandedWsId === workspace.id}
              onChange={(_, expanded) => setExpandedWsId(expanded ? workspace.id : false)}
              disableGutters
              elevation={0}
              sx={{
                border: (t) => `1px solid ${t.palette.divider}`,
                borderRadius: 1,

                '&:before': { display: 'none' },
                mb: 1.5,
                overflow: 'hidden',
              }}
            >
              <AccordionSummary
                expandIcon={<ExpandMoreIcon />}
                sx={{
                  px: 2,
                  minHeight: 64,
                  '& .MuiAccordionSummary-content': { my: 1.25, alignItems: 'center' },
                }}
              >
                <Stack sx={{ minWidth: 0, pr: 1 }}>
                  <Typography variant="subtitle1" fontWeight={700} noWrap title={workspace.name}>
                    {workspace.name}
                  </Typography>
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{
                      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, monospace',
                      wordBreak: 'break-all',
                    }}
                  >
                    Workspace Id: {workspace.id}
                  </Typography>
                </Stack>
              </AccordionSummary>
              <AccordionDetails sx={{ pt: 0, px: 2, pb: 2 }}>
                <MembersTable
                  members={members}
                  onDeactivateRequest={(member) => handleDeactivateRequest(workspace.id, member)}
                  onRoleChange={(memberId, role) => {
                    void handleRoleChange(workspace.id, memberId, role);
                  }}
                />
              </AccordionDetails>
            </Accordion>
          ))}
        </Stack>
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
    </Box>
  );
}
