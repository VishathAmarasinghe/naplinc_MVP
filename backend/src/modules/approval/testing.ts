import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import app from '../../app';
import prisma from '../../shared/database/prisma';
import { assertLocalServices, callAs, createTestWorkspace, type TestUser } from '../../shared/testing/localDb';
import { ensureStatuses } from '../posts/postRecords';

export const STEP_1 = 'In review';
export const STEP_2 = 'Client review';

/** For the database tests: a workspace with every role, two clients and two review steps, behind the real app. */
export async function startApprovalTest() {
  assertLocalServices();
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const api = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  const own = await createTestWorkspace(['ADMIN', 'CONTENT_MANAGER', 'TEAM_MEMBER', 'CLIENT']);
  const { workspaceId, users } = own;
  const extra: string[] = [];
  const addMember = async (name: string, role: 'CLIENT' | 'TEAM_MEMBER' | 'CONTENT_MANAGER'): Promise<TestUser> => {
    const user = await prisma.user.create({
      data: {
        email: `${name.toLowerCase()}-${workspaceId}@safety.test`,
        name,
        memberships: { create: { workspaceId, role } },
      },
      select: { id: true, email: true },
    });
    extra.push(user.id);
    return user;
  };
  const client2 = await addMember('Client2', 'CLIENT');
  await ensureStatuses(workspaceId);
  await prisma.postStatus.updateMany({ where: { workspaceId, sequence: { gte: 2 } }, data: { sequence: { increment: 1 } } });
  await prisma.postStatus.create({
    data: { workspaceId, group: 'REVIEW', name: STEP_2, color: '#9333ea', sequence: 2 },
  });
  const statuses = await ensureStatuses(workspaceId);
  const statusId = (name: string) => statuses.find((status) => status.name === name)!.id;

  const call = async (status: number, user: TestUser, method: string, route: string, body?: object): Promise<any> => {
    const res = await callAs(api, user, method, `workspaces/${workspaceId}/${route}`, body);
    const text = await res.text();
    assert.equal(res.status, status, `${user.email} ${method} ${route}: ${text}`);
    return text ? JSON.parse(text) : null;
  };
  const get = async (user: TestUser, id: string) => (await call(200, user, 'GET', `posts/${id}`)).post;
  const makePost = async (author: TestUser, text = 'Hello') => {
    const { post } = await call(201, author, 'POST', 'posts', {});
    return (await call(200, author, 'PATCH', `posts/${post.id}`, { revision: 0, text })).post;
  };
  const steps = (first: object[], second: object[]) => [
    { statusId: statusId(STEP_1), approvers: first },
    { statusId: statusId(STEP_2), approvers: second },
  ];
  const request = async (user: TestUser, id: string, first: object[], second: object[], more: object = {}, status = 201) =>
    call(status, user, 'POST', `posts/${id}/approval/request`, {
      revision: (await get(users.ADMIN, id)).revision,
      steps: steps(first, second),
      ...more,
    });
  const decide = async (user: TestUser, id: string, decision: string, comment?: string, status = 200) => {
    const { mine, round } = (await get(user, id)).approval;
    return call(status, user, 'POST', `posts/${id}/approval/decision`, {
      roundId: mine?.roundId ?? round?.id ?? 'none',
      step: mine?.step ?? 0,
      decision,
      comment,
    });
  };
  const setRequired = (required: boolean, more: object = {}) =>
    prisma.approvalSettings.upsert({
      where: { workspaceId },
      create: { workspaceId, required, ...more },
      update: { required, ...more },
    });
  const waiting = async (user: TestUser) =>
    (await call(200, user, 'GET', 'posts/waiting')).items.map((item: any) => item.id) as string[];

  const stop = async () => {
    await own.remove();
    await prisma.user.deleteMany({ where: { id: { in: extra } } });
    server.close();
  };
  return {
    api, workspaceId, users, client2, addMember, statusId, call, get, makePost, steps, request, decide, setRequired, waiting, stop,
  };
}

export const role = (name: string) => ({ kind: 'ROLE', role: name });
export const named = (user: TestUser) => ({ kind: 'MEMBER', userId: user.id });
export const mail = (email: string) => ({ kind: 'EMAIL', email });

export function runSpec(name: string, main: () => Promise<void>) {
  main()
    .then(() => {
      console.log(`${name}: ok`);
      process.exit(0);
    })
    .catch((error) => {
      console.error(error);
      process.exit(1);
    });
}
