import type { NotificationType } from '@prisma/client';
import prisma from '../../shared/database/prisma';
import { appUrl, sendMail } from '../../shared/mail';
import { renderMail, type Mail } from '../../shared/mail/mailTemplate';

type NotifyInput = {
  userId: string;
  workspaceId: string;
  type: NotificationType;
  postId: string;
  data: { actorName: string; excerpt: string; stepName?: string };
  /** Builds the email from the address of the post. `null`: this person gets no email from here. */
  mail: ((url: string) => Mail) | null;
  /** One email until the notification is read, for things that come often. */
  once?: boolean;
};

const LIST_LENGTH = 20;

export const commentMail =
  ({ actorName, excerpt }: { actorName: string; excerpt: string }) =>
  (url: string): Mail =>
    renderMail({
      subject: `${actorName} commented on your post`,
      preview: excerpt,
      heading: 'New comment on your post',
      blocks: [
        { kind: 'quote', label: `${actorName} wrote`, text: excerpt },
        { kind: 'button', label: 'Open the post', url },
      ],
      footer: 'You get this email because you wrote the post. Further comments come by email again after you have opened it.',
    });

/** Only from workspaces where this person is still a member. */
const visibleTo = (userId: string) => ({
  userId,
  workspace: { members: { some: { userId, state: 'ACTIVE' as const } } },
});

export class NotificationsService {
  /**
   * Adds a notification for a member and sends the email, in the background; an error there is only logged.
   */
  async notify({ userId, workspaceId, type, postId, data, mail, once }: NotifyInput): Promise<void> {
    const member = await prisma.workspaceMember.findFirst({
      where: { userId, workspaceId, state: 'ACTIVE' },
      select: { user: { select: { email: true } } },
    });
    if (!member) return;

    const alreadyTold =
      once &&
      (await prisma.notification.findFirst({
        where: { userId, type, postId, readAt: null },
        select: { id: true },
      }));
    await prisma.notification.create({ data: { userId, workspaceId, type, postId, data } });
    if (alreadyTold || !mail) return;

    void sendMail(member.user.email, mail(appUrl(`/posts/${postId}?workspace=${workspaceId}`))).catch((error) =>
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
