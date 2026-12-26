import { LinkedInConnectionKind } from '@prisma/client';
import { config } from '../../shared/config';
import prisma from '../../shared/database/prisma';
import { SecretUnreadableError, decryptSecret, encryptSecret, isEncrypted } from '../../shared/security/secrets';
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
    const key = config.auth.tokenEncryptionKey;
    const accessToken = encryptSecret(input.accessToken, key);
    const refreshToken = input.refreshToken && encryptSecret(input.refreshToken, key);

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
        accessToken,
        refreshToken,
        accessTokenExpiresAt: input.accessTokenExpiresAt,
      },
      update: {
        connectedByUserId: input.connectedByUserId,
        personUrn: input.personUrn,
        displayName: input.displayName,
        headline: input.headline,
        avatarUrl: input.avatarUrl,
        accessToken,
        refreshToken,
        accessTokenExpiresAt: input.accessTokenExpiresAt,
      },
      select: { id: true },
    });
  }

  /** Throws `RECONNECT_REQUIRED` when the stored token cannot be read, for example after a key change. */
  async getAccessToken(workspaceId: string, connectionId: string): Promise<string> {
    const row = await prisma.linkedInConnection.findFirst({
      where: { id: connectionId, workspaceId },
      select: { accessToken: true },
    });
    if (!row) throw new Error('Connection not found');
    if (!isEncrypted(row.accessToken)) return row.accessToken;
    try {
      return decryptSecret(row.accessToken, config.auth.tokenEncryptionKey);
    } catch (error) {
      if (error instanceof SecretUnreadableError) throw new Error('RECONNECT_REQUIRED');
      throw error;
    }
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
