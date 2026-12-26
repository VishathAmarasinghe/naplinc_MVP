import { randomUUID } from 'node:crypto';
import type { WorkspaceMemberRole } from '@prisma/client';
import { config } from '../config';
import prisma from '../database/prisma';

const LOCAL_HOSTS = ['localhost', '127.0.0.1'];

/** Tests that write data run only against the local database and the local mail catcher. */
export function assertLocalServices(): void {
  const dbHost = config.database.url ? new URL(config.database.url).hostname : 'not set';
  if (!LOCAL_HOSTS.includes(dbHost)) {
    throw new Error('Refusing to run: DATABASE_URL is not on localhost.');
  }
  if (!LOCAL_HOSTS.includes(config.mail.host)) {
    throw new Error('Refusing to run: SMTP_HOST is not on localhost.');
  }
}

export type TestUser = { id: string; email: string };

/** A workspace with one new user per role. `remove` deletes everything that was made. */
export async function createTestWorkspace(roles: WorkspaceMemberRole[], name = 'Safety test') {
  const run = randomUUID();
  const users = {} as Record<WorkspaceMemberRole, TestUser>;
  const userIds: string[] = [];
  let workspaceId: string | undefined;

  const remove = async () => {
    if (workspaceId) await prisma.workspace.deleteMany({ where: { id: workspaceId } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  };

  try {
    for (const role of new Set<WorkspaceMemberRole>(['OWNER', ...roles])) {
      const user = await prisma.user.create({
        data: { email: `${role.toLowerCase()}-${run}@safety.test`, name: role },
        select: { id: true, email: true },
      });
      users[role] = user;
      userIds.push(user.id);
    }
    const workspace = await prisma.workspace.create({
      data: {
        name,
        ownerId: users.OWNER.id,
        members: {
          create: (Object.keys(users) as WorkspaceMemberRole[]).map((role) => ({
            userId: users[role].id,
            role,
          })),
        },
      },
    });
    workspaceId = workspace.id;
    return { workspaceId: workspace.id, users, remove };
  } catch (error) {
    await remove();
    throw error;
  }
}

/** The HTML of the newest email to this address, from Mailpit. */
export async function readLatestMail(to: string): Promise<string> {
  const base = process.env.MAILPIT_URL || 'http://localhost:8025';
  const query = encodeURIComponent(`to:"${to}"`);
  const found = (await (await fetch(`${base}/api/v1/search?query=${query}`)).json()) as {
    messages: { ID: string }[];
  };
  if (!found.messages.length) throw new Error(`No email for ${to}`);
  const mail = (await (await fetch(`${base}/api/v1/message/${found.messages[0].ID}`)).json()) as { HTML: string };
  return mail.HTML;
}
