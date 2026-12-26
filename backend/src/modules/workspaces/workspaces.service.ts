import crypto from 'crypto';
import { WorkspaceMemberRole } from '@prisma/client';
import prisma from '../../shared/database/prisma';
import { appUrl, sendMail } from '../../shared/mail';
import { inviteMail } from './inviteMail';
import { ROLE_LABEL } from './roleLabels';
import { assignableRoles, can, type WorkspaceAction } from './permissions';

const INVITE_EXPIRY_DAYS = 14;

export const ROLE_DISPLAY = ROLE_LABEL;

const DISPLAY_TO_ROLE: Record<string, WorkspaceMemberRole> = {
  Owner: 'OWNER',
  Admin: 'ADMIN',
  Client: 'CLIENT',
  'Team Member': 'TEAM_MEMBER',
  'Content Manager': 'CONTENT_MANAGER',
};

const ASSIGNEE: WorkspaceMemberRole[] = ['ADMIN', 'CLIENT', 'TEAM_MEMBER', 'CONTENT_MANAGER'];

export function parseAssignableRole(input: string): WorkspaceMemberRole | null {
  const t = input.trim();
  const fromLabel = DISPLAY_TO_ROLE[t];
  if (fromLabel && fromLabel !== 'OWNER') return fromLabel;
  const normalized = t.toUpperCase().replace(/-/g, '_');
  if (ASSIGNEE.includes(normalized as WorkspaceMemberRole)) {
    return normalized as WorkspaceMemberRole;
  }
  return null;
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function defaultWorkspaceName(name: string | null | undefined, email: string): string {
  const base = (name && name.trim()) || email.split('@')[0] || 'My';
  return `${base}'s Workspace`;
}

export class WorkspacesService {
  async createDefaultWorkspace(userId: string, name?: string | null, email?: string): Promise<void> {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) return;

    const wsName = defaultWorkspaceName(name ?? user.name, email ?? user.email);

    await prisma.$transaction(async (tx) => {
      const ws = await tx.workspace.create({
        data: {
          name: wsName,
          ownerId: userId,
          plan: 'Free',
        },
      });
      await tx.workspaceMember.create({
        data: {
          workspaceId: ws.id,
          userId,
          role: 'OWNER',
          state: 'ACTIVE',
        },
      });
      await tx.user.update({
        where: { id: userId },
        data: { activeWorkspaceId: ws.id },
      });
    });
  }

  async buildWorkspacesSummary(userId: string) {
    const rows = await prisma.workspaceMember.findMany({
      where: { userId, state: 'ACTIVE' },
      include: { workspace: true },
      orderBy: { joinedAt: 'asc' },
    });

    const workspaceIds = [...new Set(rows.map((r) => r.workspaceId))];
    const countByWorkspace = new Map<string, number>();
    if (workspaceIds.length > 0) {
      const grouped = await prisma.workspaceMember.groupBy({
        by: ['workspaceId'],
        where: { workspaceId: { in: workspaceIds }, state: 'ACTIVE' },
        _count: { id: true },
      });
      for (const g of grouped) {
        countByWorkspace.set(g.workspaceId, g._count.id);
      }
    }

    const fmt = (d: Date) =>
      d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

    return rows.map((r) => ({
      id: r.workspace.id,
      name: r.workspace.name,
      plan: r.workspace.plan,
      role: ROLE_DISPLAY[r.role],
      roleKey: r.role,
      imageUrl: r.workspace.imageUrl,
      memberCount: countByWorkspace.get(r.workspace.id) ?? 0,
      createdAtLabel: fmt(r.workspace.createdAt),
    }));
  }

  async getMePayload(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        imageUrl: true,
        activeWorkspaceId: true,
      },
    });
    if (!user) return null;
    let workspaces = await this.buildWorkspacesSummary(userId);
    if (workspaces.length === 0) {
      await this.createDefaultWorkspace(user.id, user.name, user.email);
      workspaces = await this.buildWorkspacesSummary(userId);
    }
    let activeWorkspaceId = user.activeWorkspaceId;
    if (activeWorkspaceId && !workspaces.some((w) => w.id === activeWorkspaceId)) {
      activeWorkspaceId = workspaces[0]?.id ?? null;
      if (activeWorkspaceId) {
        await prisma.user.update({
          where: { id: userId },
          data: { activeWorkspaceId },
        });
      }
    }
    if (!activeWorkspaceId && workspaces.length > 0) {
      activeWorkspaceId = workspaces[0].id;
      await prisma.user.update({
        where: { id: userId },
        data: { activeWorkspaceId },
      });
    }
    return {
      ...user,
      activeWorkspaceId,
      workspaces,
    };
  }

  async setActiveWorkspace(userId: string, workspaceId: string) {
    const ok = await prisma.workspaceMember.findFirst({
      where: { userId, workspaceId, state: 'ACTIVE' },
    });
    if (!ok) throw new Error('Workspace not found or access denied');
    await prisma.user.update({
      where: { id: userId },
      data: { activeWorkspaceId: workspaceId },
    });
    return this.getMePayload(userId);
  }

  async assertWorkspaceAccess(
    userId: string,
    workspaceId: string
  ): Promise<{ member: { id: string; role: WorkspaceMemberRole } }> {
    const member = await prisma.workspaceMember.findFirst({
      where: { userId, workspaceId, state: 'ACTIVE' },
    });
    if (!member) throw new Error('Forbidden');
    return { member: { id: member.id, role: member.role } };
  }

  /** Like `assertWorkspaceAccess`, and the role must be allowed to do this (see permissions.ts). */
  async assertCan(userId: string, workspaceId: string, action: WorkspaceAction) {
    const access = await this.assertWorkspaceAccess(userId, workspaceId);
    if (!can(access.member.role, action)) throw new Error('Forbidden');
    return access;
  }

  async listWorkspaces(userId: string) {
    return this.buildWorkspacesSummary(userId);
  }

  async createWorkspace(userId: string, name: string, imageUrl?: string | null) {
    const ws = await prisma.workspace.create({
      data: {
        name: name.trim(),
        ownerId: userId,
        imageUrl: imageUrl ?? null,
        plan: 'Free',
      },
    });
    await prisma.workspaceMember.create({
      data: {
        workspaceId: ws.id,
        userId,
        role: 'OWNER',
        state: 'ACTIVE',
      },
    });
    return ws;
  }

  async updateWorkspace(userId: string, workspaceId: string, data: { name?: string; imageUrl?: string | null }) {
    const ws = await prisma.workspace.findFirst({
      where: { id: workspaceId, ownerId: userId },
    });
    if (!ws) throw new Error('Workspace not found or not owner');
    return prisma.workspace.update({
      where: { id: workspaceId },
      data: {
        ...(data.name != null ? { name: data.name.trim() } : {}),
        ...(data.imageUrl !== undefined ? { imageUrl: data.imageUrl } : {}),
      },
    });
  }

  async deleteWorkspace(userId: string, workspaceId: string) {
    const ws = await prisma.workspace.findFirst({
      where: { id: workspaceId, ownerId: userId },
    });
    if (!ws) throw new Error('Workspace not found or not owner');
    const otherCount = await prisma.workspaceMember.count({
      where: { userId, state: 'ACTIVE', workspaceId: { not: workspaceId } },
    });
    if (otherCount === 0) {
      throw new Error('You must keep at least one workspace');
    }
    await prisma.$transaction(async (tx) => {
      await tx.user.updateMany({
        where: { activeWorkspaceId: workspaceId },
        data: { activeWorkspaceId: null },
      });
      await tx.workspace.delete({ where: { id: workspaceId } });
    });
    const next = await prisma.workspaceMember.findFirst({
      where: { userId, state: 'ACTIVE' },
    });
    if (next) {
      await prisma.user.update({
        where: { id: userId },
        data: { activeWorkspaceId: next.workspaceId },
      });
    }
  }

  async listMembers(workspaceId: string) {
    const members = await prisma.workspaceMember.findMany({
      where: { workspaceId },
      include: { user: { select: { id: true, email: true, name: true } } },
      orderBy: { joinedAt: 'asc' },
    });
    const pendingInvites = await prisma.workspaceInvite.findMany({
      where: { workspaceId, status: 'PENDING' },
      orderBy: { createdAt: 'asc' },
    });
    const declinedInvites = await prisma.workspaceInvite.findMany({
      where: { workspaceId, status: 'DECLINED' },
      orderBy: { createdAt: 'desc' },
    });

    const fmt = (d: Date) =>
      d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

    const memberRows = members.map((m) => ({
      id: m.id,
      kind: 'member' as const,
      name: m.user.name || m.user.email.split('@')[0],
      email: m.user.email,
      joinedAtLabel: fmt(m.joinedAt),
      role: ROLE_DISPLAY[m.role],
      roleKey: m.role,
      state: (m.state === 'INACTIVE' ? 'inactive' : 'active') as 'inactive' | 'active',
    }));

    const inviteRows = pendingInvites.map((inv) => ({
      id: inv.id,
      kind: 'invite' as const,
      name: inv.email.split('@')[0],
      email: inv.email,
      joinedAtLabel: '—',
      role: ROLE_DISPLAY[inv.role],
      roleKey: inv.role,
      state: 'invited' as const,
    }));

    const declinedRows = declinedInvites.map((inv) => ({
      id: inv.id,
      kind: 'invite' as const,
      name: inv.email.split('@')[0],
      email: inv.email,
      joinedAtLabel: fmt(inv.createdAt),
      role: ROLE_DISPLAY[inv.role],
      roleKey: inv.role,
      state: 'declined' as const,
    }));

    return [...memberRows, ...inviteRows, ...declinedRows];
  }

  async createInvite(
    actorUserId: string,
    workspaceId: string,
    emailRaw: string,
    roleLabel: string
  ): Promise<void> {
    const { member: actor } = await this.assertCan(actorUserId, workspaceId, 'members.invite');
    const role = parseAssignableRole(roleLabel);
    if (!role) throw new Error('Invalid role');
    if (!assignableRoles(actor.role).includes(role)) throw new Error('Forbidden');

    const email = emailRaw.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Invalid email');

    const existingMember = await prisma.workspaceMember.findFirst({
      where: { workspaceId, user: { email: { equals: email, mode: 'insensitive' } }, state: 'ACTIVE' },
    });
    if (existingMember) throw new Error('User is already a member');

    const pending = await prisma.workspaceInvite.findFirst({
      where: { workspaceId, email, status: 'PENDING' },
    });
    if (pending) throw new Error('An invite is already pending for this email');

    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashToken(token);
    const expiresAt = new Date(Date.now() + INVITE_EXPIRY_DAYS * 24 * 60 * 60 * 1000);

    const ws = await prisma.workspace.findUnique({ where: { id: workspaceId } });
    if (!ws) throw new Error('Workspace not found');

    const inviter = await prisma.user.findUnique({
      where: { id: actorUserId },
      select: { name: true, email: true },
    });

    const invite = await prisma.workspaceInvite.create({
      data: {
        workspaceId,
        email,
        role,
        tokenHash,
        invitedById: actorUserId,
        expiresAt,
        status: 'PENDING',
      },
    });

    try {
      await sendMail(
        email,
        inviteMail({
          inviterName: inviter?.name?.trim() || inviter?.email || 'A member',
          workspaceName: ws.name,
          role: ROLE_DISPLAY[role],
          url: appUrl(`/signin?invite=${encodeURIComponent(token)}`),
          days: INVITE_EXPIRY_DAYS,
        })
      );
    } catch (error) {
      // Nobody has the link, and a pending invite would block a second try
      console.error('[workspaces] invite email failed:', error instanceof Error ? error.message : error);
      await prisma.workspaceInvite.deleteMany({ where: { id: invite.id } });
      throw new Error('The invitation email could not be sent. Please try again.');
    }
  }

  async deactivateMember(actorUserId: string, workspaceId: string, memberId: string): Promise<void> {
    await this.assertCan(actorUserId, workspaceId, 'members.manage');
    const target = await prisma.workspaceMember.findFirst({
      where: { id: memberId, workspaceId },
      include: { user: true },
    });
    if (!target) throw new Error('Member not found');
    if (target.role === 'OWNER') throw new Error('Cannot deactivate owner');

    if (target.state === 'ACTIVE') {
      await prisma.workspaceMember.update({
        where: { id: memberId },
        data: { state: 'INACTIVE' },
      });
    }

    const pendingInvite = await prisma.workspaceInvite.findFirst({
      where: { workspaceId, email: target.user.email, status: 'PENDING' },
    });
    if (pendingInvite) {
      await prisma.workspaceInvite.update({
        where: { id: pendingInvite.id },
        data: { status: 'CANCELLED' },
      });
    }
  }

  async deactivateInvite(actorUserId: string, workspaceId: string, inviteId: string): Promise<void> {
    await this.assertCan(actorUserId, workspaceId, 'members.manage');
    const inv = await prisma.workspaceInvite.findFirst({
      where: { id: inviteId, workspaceId, status: 'PENDING' },
    });
    if (!inv) throw new Error('Invite not found');
    await prisma.workspaceInvite.update({
      where: { id: inviteId },
      data: { status: 'DECLINED' },
    });
  }

  /** Deactivate by row id: member row or pending invite id */
  async deactivateRow(actorUserId: string, workspaceId: string, rowId: string): Promise<void> {
    const invite = await prisma.workspaceInvite.findFirst({
      where: { id: rowId, workspaceId, status: 'PENDING' },
    });
    if (invite) {
      await this.deactivateInvite(actorUserId, workspaceId, rowId);
      return;
    }
    await this.deactivateMember(actorUserId, workspaceId, rowId);
  }

  async updateMemberOrInviteRole(
    actorUserId: string,
    workspaceId: string,
    rowId: string,
    roleLabel: string
  ): Promise<void> {
    const { member: actor } = await this.assertCan(actorUserId, workspaceId, 'members.manage');
    const newRole = parseAssignableRole(roleLabel);
    if (!newRole) throw new Error('Invalid role');
    if (!assignableRoles(actor.role).includes(newRole)) throw new Error('Forbidden');

    const inv = await prisma.workspaceInvite.findFirst({
      where: { id: rowId, workspaceId, status: 'PENDING' },
    });
    if (inv) {
      await prisma.workspaceInvite.update({ where: { id: rowId }, data: { role: newRole } });
      return;
    }

    const target = await prisma.workspaceMember.findFirst({
      where: { id: rowId, workspaceId },
    });
    if (!target) throw new Error('Member not found');
    if (target.role === 'OWNER') throw new Error('Cannot change owner role here');
    await prisma.workspaceMember.update({
      where: { id: rowId },
      data: { role: newRole },
    });
  }

  async acceptInviteToken(userId: string, token: string): Promise<void> {
    const tokenHash = hashToken(token);
    const invite = await prisma.workspaceInvite.findFirst({
      where: { tokenHash, status: 'PENDING', expiresAt: { gt: new Date() } },
      include: { workspace: true },
    });
    if (!invite) throw new Error('Invalid or expired invite');

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.email.toLowerCase() !== invite.email.toLowerCase()) {
      throw new Error('Invite email does not match your account');
    }

    await prisma.$transaction(async (tx) => {
      await tx.workspaceInvite.update({
        where: { id: invite.id },
        data: { status: 'ACCEPTED' },
      });
      await tx.workspaceMember.upsert({
        where: {
          workspaceId_userId: { workspaceId: invite.workspaceId, userId },
        },
        create: {
          workspaceId: invite.workspaceId,
          userId,
          role: invite.role,
          state: 'ACTIVE',
        },
        update: { state: 'ACTIVE', role: invite.role },
      });
    });
  }
}

export const workspacesService = new WorkspacesService();
