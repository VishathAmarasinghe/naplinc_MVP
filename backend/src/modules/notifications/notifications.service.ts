import type { NotificationType } from '@prisma/client';
import prisma from '../../shared/database/prisma';
import { config } from '../../shared/config';
import { escapeHtml, sendMail } from '../../shared/mail';

type NotifyInput = {
  userId: string;
  workspaceId: string;
  type: NotificationType;
  postId: string;
  data: { actorName: string; excerpt: string };
};

const LIST_LENGTH = 20;

const EMAIL: Record<NotificationType, (data: NotifyInput['data']) => { subject: string; html: string; button: string }> = {
  POST_COMMENT: ({ actorName, excerpt }) => ({
    subject: `${actorName} commented on your post`,
    html: `<p><strong>${escapeHtml(actorName)}</strong> commented on your post:</p>
      <blockquote>${escapeHtml(excerpt)}</blockquote>`,
    button: 'Open the post',
  }),
};

/** Only from workspaces where this person is still a member. */
const visibleTo = (userId: string) => ({
  userId,
  workspace: { members: { some: { userId, state: 'ACTIVE' as const } } },
});

export class NotificationsService {
  /**
   * Adds a notification, and sends an email unless the person still has an unread one of the same type
   * for the same post. The email goes out in the background; an error there is only logged.
   */
  async notify(input: NotifyInput): Promise<void> {
    const { userId, workspaceId, type, postId, data } = input;
    const member = await prisma.workspaceMember.findFirst({
      where: { userId, workspaceId, state: 'ACTIVE' },
      select: { user: { select: { email: true } } },
    });
    if (!member) return;

    const alreadyTold = await prisma.notification.findFirst({
      where: { userId, type, postId, readAt: null },
      select: { id: true },
    });
    await prisma.notification.create({ data: { userId, workspaceId, type, postId, data } });
    if (alreadyTold) return;

    const { subject, html, button } = EMAIL[type](data);
    const url = `${config.frontendUrl.replace(/\/+$/, '')}/posts/${postId}?workspace=${workspaceId}`;
    void sendMail(member.user.email, subject, `${html}<p><a href="${url}">${button}</a></p>`).catch((error) =>
      console.error('[notifications] email failed:', error instanceof Error ? error.message : error)
    );
  }

  async list(userId: string) {
    const rows = await prisma.notification.findMany({
      where: visibleTo(userId),
      orderBy: { createdAt: 'desc' },
      take: LIST_LENGTH,
      include: { workspace: { select: { name: true } } },
    });
    return rows.map(({ id, type, postId, workspaceId, workspace, data, readAt, createdAt }) => ({
      id,
      type,
      postId,
      workspaceId,
      workspaceName: workspace.name,
      data,
      readAt,
      createdAt,
    }));
  }

  async unreadCount(userId: string): Promise<number> {
    return prisma.notification.count({ where: { ...visibleTo(userId), readAt: null } });
  }

  async markRead(userId: string, which: { all: true } | { ids: string[] } | { postId: string }): Promise<void> {
    await prisma.notification.updateMany({
      where: { userId, readAt: null, ...('ids' in which ? { id: { in: which.ids } } : 'postId' in which ? { postId: which.postId } : {}) },
      data: { readAt: new Date() },
    });
  }
}

export const notificationsService = new NotificationsService();
