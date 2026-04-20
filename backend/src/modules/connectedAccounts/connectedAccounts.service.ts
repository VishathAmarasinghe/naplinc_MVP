import { LinkedInConnectionKind } from '@prisma/client';
import prisma from '../../shared/database/prisma';
import { workspacesService } from '../workspaces/workspaces.service';

const MANAGE_ROLES = ['OWNER', 'ADMIN', 'CONTENT_MANAGER'] as const;

async function assertCanManageConnections(userId: string, workspaceId: string): Promise<void> {
  await workspacesService.assertWorkspaceAccess(userId, workspaceId, [...MANAGE_ROLES]);
}

export class ConnectedAccountsService {
  async list(workspaceId: string, userId: string) {
    await assertCanManageConnections(userId, workspaceId);
    const rows = await prisma.linkedInConnection.findMany({
      where: { workspaceId },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        kind: true,
        linkedinSub: true,
        personUrn: true,
        displayName: true,
        headline: true,
        avatarUrl: true,
        createdAt: true,
      },
    });
    const personal = rows
      .filter((r) => r.kind === LinkedInConnectionKind.PERSONAL)
      .map((r) => ({
        id: r.id,
        name: r.displayName || r.linkedinSub,
        headline: r.headline || '—',
        avatarUrl: r.avatarUrl || '',
        type: 'personal' as const,
      }));
    const organization = rows
      .filter((r) => r.kind === LinkedInConnectionKind.ORGANIZATION)
      .map((r) => ({
        id: r.id,
        name: r.displayName || r.linkedinSub,
        headline: r.headline || '—',
        avatarUrl: r.avatarUrl || '',
        type: 'page' as const,
      }));
    return { personal, organization };
  }

  async upsertPersonalConnection(input: {
    workspaceId: string;
    connectedByUserId: string;
    linkedinSub: string;
    personUrn: string;
    displayName: string | null;
    headline: string | null;
    avatarUrl: string | null;
    accessToken: string;
    refreshToken: string | null;
    accessTokenExpiresAt: Date | null;
  }) {
    await assertCanManageConnections(input.connectedByUserId, input.workspaceId);

    return prisma.linkedInConnection.upsert({
      where: {
        workspaceId_linkedinSub: {
          workspaceId: input.workspaceId,
          linkedinSub: input.linkedinSub,
        },
      },
      create: {
        workspaceId: input.workspaceId,
        connectedByUserId: input.connectedByUserId,
        kind: LinkedInConnectionKind.PERSONAL,
        linkedinSub: input.linkedinSub,
        personUrn: input.personUrn,
        displayName: input.displayName,
        headline: input.headline,
        avatarUrl: input.avatarUrl,
        accessToken: input.accessToken,
        refreshToken: input.refreshToken,
        accessTokenExpiresAt: input.accessTokenExpiresAt,
      },
      update: {
        connectedByUserId: input.connectedByUserId,
        personUrn: input.personUrn,
        displayName: input.displayName,
        headline: input.headline,
        avatarUrl: input.avatarUrl,
        accessToken: input.accessToken,
        refreshToken: input.refreshToken,
        accessTokenExpiresAt: input.accessTokenExpiresAt,
      },
      select: { id: true },
    });
  }

  async deleteConnection(workspaceId: string, connectionId: string, userId: string): Promise<void> {
    await assertCanManageConnections(userId, workspaceId);
    const row = await prisma.linkedInConnection.findFirst({
      where: { id: connectionId, workspaceId },
    });
    if (!row) {
      throw new Error('Connection not found');
    }
    await prisma.linkedInConnection.delete({ where: { id: connectionId } });
  }
}

export const connectedAccountsService = new ConnectedAccountsService();
