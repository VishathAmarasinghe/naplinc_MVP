import assert from 'node:assert/strict';
import prisma from '../../shared/database/prisma';
import { callAs, createTestWorkspace, type TestUser } from '../../shared/testing/localDb';
import { mail, role, runSpec, startApprovalTest, STEP_1, STEP_2 } from '../approval/testing';
import { postsService } from './posts.service';

const CM = role('CONTENT_MANAGER');
const COLOR = '#0891b2';
const ACTIONS = ['MOVE', 'REQUEST', 'EDIT', 'SKIP', 'OVERRIDE'];
type Test = Awaited<ReturnType<typeof startApprovalTest>>;

const boardOf = async (t: Test, user: TestUser, query = '') =>
  (await t.call(200, user, 'GET', `posts/board${query && `?${query}`}`)).board.columns as any[];
const columnOf = async (t: Test, user: TestUser, name: string, query = '') =>
  (await boardOf(t, user, query)).find((column) => column.name === name);
const idsOf = async (t: Test, user: TestUser, name: string, query = 'perColumn=300') =>
  (await columnOf(t, user, name, query)).cards.map((card: any) => card.id) as string[];

/** What the board promises about a card is what the server does, for every state, status and person. */
async function dropsAreTrue(required: boolean) {
  const t = await startApprovalTest();
  const { OWNER, ADMIN, CONTENT_MANAGER, TEAM_MEMBER, CLIENT } = t.users;
  try {
    await t.setRequired(required);
    const other = await t.addMember('Other', 'TEAM_MEMBER');
    await t.call(201, ADMIN, 'POST', 'statuses', { group: 'PREPARING', name: 'Ideas', color: COLOR });
    const { statuses } = await t.call(201, ADMIN, 'POST', 'statuses', { group: 'READY', name: 'Ready soon', color: COLOR });
    const steps = t.steps([CM], [role('CLIENT')]);
    const request = (id: string) => t.request(TEAM_MEMBER, id, [CM], [role('CLIENT')]);
    const make: Record<string, () => Promise<string>> = {
      preparing: async () => (await t.makePost(TEAM_MEMBER)).id,
      'step 1': async () => {
        const id = await make.preparing();
        await request(id);
        return id;
      },
      'step 2': async () => {
        const id = await make['step 1']();
        await t.decide(CONTENT_MANAGER, id, 'APPROVED');
        return id;
      },
      approved: async () => {
        const id = await make['step 2']();
        await t.decide(CLIENT, id, 'APPROVED');
        return id;
      },
      'ready, not approved': async () => {
        const { id, revision } = await t.makePost(TEAM_MEMBER);
        await t.setRequired(false);
        await t.call(200, TEAM_MEMBER, 'PATCH', `posts/${id}`, { revision, statusId: t.statusId('Approved') });
        await t.setRequired(required);
        return id;
      },
    };
    const read = (id: string) =>
      prisma.post.findUniqueOrThrow({ where: { id }, include: { status: true, approvalRounds: { where: { state: 'OPEN' } } } });
    const seen = new Set<string>();

    for (const [state, create] of Object.entries(make)) {
      for (const [who, user] of Object.entries({ owner: OWNER, author: TEAM_MEMBER, other })) {
        let id: string | null = null;
        for (const target of statuses as any[]) {
          id ??= await create();
          const before = await read(id);
          if (target.id === before.statusId) continue;
          const card = (await columnOf(t, user, before.status.name, 'perColumn=1')).cards[0];
          assert.equal(card.id, id, 'a card that arrives is on top');
          const code = card.drops[target.id] as string;
          const where = `${state}, ${who}, to ${target.name}, required ${required}: ${code}`;
          seen.add(code);
          assert.ok(code, where);
          const base = { revision: before.revision, statusId: target.id };
          const send = (method: string, route: string, body: object) =>
            callAs(`${t.api}/workspaces/${t.workspaceId}`, user, method, `posts/${id}${route}`, body);
          const calls: Record<string, () => Promise<Response>> = {
            MOVE: () => send('PATCH', '', base),
            EDIT: () => send('POST', '/approval/edit', base),
            SKIP: () => send('POST', '/approval/skip', { ...base, reason: 'x' }),
            OVERRIDE: () => send('POST', '/approval/override', { ...base, reason: 'x' }),
            REQUEST: () => send('POST', '/approval/request', { revision: before.revision, steps }),
          };
          const isAction = ACTIONS.includes(code);
          for (const name of isAction ? [code] : ['MOVE', 'EDIT', 'SKIP', 'OVERRIDE']) {
            const answer = await calls[name]();
            const said = `${where}; ${name} answered ${answer.status} ${await answer.text()}`;
            if (isAction) assert.ok(answer.ok, said);
            else assert.ok([400, 403].includes(answer.status), said);
            const after = await read(id);
            assert.equal(after.status.name, isAction ? (code === 'REQUEST' ? STEP_1 : target.name) : before.status.name, said);
            if (!isAction) assert.equal(after.revision, before.revision, said);
            assert.equal(after.approvalRounds.length, after.status.group === 'REVIEW' ? 1 : 0, said);
            if (required && after.status.group === 'READY' && before.status.group !== 'READY') {
              assert.ok(after.approvedVersionId, said);
            }
          }
          if (isAction) id = null;
        }
      }
    }
    return seen;
  } finally {
    await t.stop();
  }
}

async function columnsAndPlaces() {
  const t = await startApprovalTest();
  const stranger = await createTestWorkspace(['OWNER']);
  const { ADMIN, CONTENT_MANAGER, TEAM_MEMBER, CLIENT } = t.users;
  const author = { userId: TEAM_MEMBER.id, role: 'TEAM_MEMBER' as const };
  const draft = t.statusId('Draft');
  const ready = t.statusId('Approved');
  const place = (status: number, id: string, belowId: string | null, statusId = draft, user = TEAM_MEMBER) =>
    t.call(status, user, 'POST', `posts/${id}/place`, { statusId, belowId });
  const patch = async (id: string, body: object) =>
    (await t.call(200, ADMIN, 'PATCH', `posts/${id}`, { revision: (await t.get(ADMIN, id)).revision, ...body })).post;
  const make = (texts: string[]) =>
    postsService.createMany(author, t.workspaceId, texts.map((text) => ({ origin: 'MANUAL', text })));
  try {
    // 1. Columns, totals, newest on top; an import keeps the order of its file
    assert.deepEqual((await boardOf(t, ADMIN)).map((c) => [c.name, c.group, c.total, c.cards.length]), [
      ['Draft', 'PREPARING', 0, 0], [STEP_1, 'REVIEW', 0, 0], [STEP_2, 'REVIEW', 0, 0],
      ['Approved', 'READY', 0, 0], ['Published', 'PUBLISHED', 0, 0],
    ]);
    const [a, b, c] = await make(['A', 'B', 'C']);
    const byAdmin = (await t.makePost(ADMIN, 'By admin')).id;
    assert.deepEqual(await idsOf(t, ADMIN, 'Draft'), [byAdmin, a, b, c]);
    const cut = await columnOf(t, ADMIN, 'Draft', 'perColumn=2');
    assert.deepEqual([cut.total, cut.cards.map((card: any) => card.id)], [4, [byAdmin, a]]);
    const [card] = cut.cards;
    assert.deepEqual([card.text, card.revision, card.waitsForMe, card.canEdit], ['By admin', 1, false, true]);
    await t.call(400, ADMIN, 'GET', 'posts/board?perColumn=301');

    // Filters
    const profile = await prisma.linkedInConnection.create({
      data: { workspaceId: t.workspaceId, connectedByUserId: ADMIN.id, linkedinSub: `sub-${t.workspaceId}`, accessToken: 'x' },
    });
    await patch(a, { profileId: profile.id });
    await patch(byAdmin, { profileId: profile.id });
    assert.deepEqual(await idsOf(t, ADMIN, 'Draft', `authorId=${ADMIN.id}`), [byAdmin]);
    assert.deepEqual(await idsOf(t, ADMIN, 'Draft', `profileId=${profile.id}`), [byAdmin, a]);
    await t.request(ADMIN, byAdmin, [CM], [mail('eva@out.test')]);
    await t.request(TEAM_MEMBER, b, [CM], [mail('eva@out.test')]);
    assert.deepEqual(await idsOf(t, CONTENT_MANAGER, STEP_1, 'waiting=true'), [b, byAdmin]);
    assert.deepEqual(await idsOf(t, ADMIN, STEP_1, 'waiting=true'), []);
    assert.equal((await columnOf(t, CONTENT_MANAGER, STEP_1)).cards[0].waitsForMe, true);
    const all = `waiting=true&authorId=${ADMIN.id}&profileId=${profile.id}`;
    assert.deepEqual((await boardOf(t, CONTENT_MANAGER, all)).map((column) => column.total), [0, 1, 0, 0, 0]);

    // 2. Clients and other workspaces
    await t.call(403, CLIENT, 'GET', 'posts/board');
    await t.call(403, stranger.users.OWNER, 'GET', 'posts/board');

    // A review step that came after the request
    const { statuses } = await t.call(201, ADMIN, 'POST', 'statuses', { group: 'REVIEW', name: 'Later', color: COLOR });
    const later = statuses.find((status: any) => status.name === 'Later').id;
    assert.equal((await columnOf(t, ADMIN, STEP_1)).cards[0].drops[later], 'NOT_A_STEP');
    await t.call(400, ADMIN, 'POST', `posts/${b}/approval/skip`, { revision: 1, statusId: later, reason: 'x' });

    // 5. Places
    const cards = await make(Array.from({ length: 40 }, (_, i) => `Card ${i}`));
    let expected = [...cards, a, c];
    const moveInModel = (id: string, belowId: string | null) => {
      expected = expected.filter((one) => one !== id);
      expected.splice(belowId === null ? 0 : expected.indexOf(belowId) + 1, 0, id);
    };
    const quiet = (id: string) =>
      prisma.post.findUniqueOrThrow({ where: { id }, include: { events: true }, omit: { boardRank: true } });
    const untouched = await quiet(cards[5]);
    for (const [id, belowId] of [
      [cards[5], null],
      [cards[5], cards[20]],
      [cards[5], c],
      [cards[5], cards[4]],
      [cards[29], cards[2]],
      // Only 30 of 42 cards are loaded: below the last one on the screen, not at the end of the column
      [cards[0], cards[28]],
    ] as const) {
      await place(200, id, belowId);
      moveInModel(id, belowId);
      assert.deepEqual(await idsOf(t, ADMIN, 'Draft'), expected);
    }
    assert.deepEqual(await idsOf(t, ADMIN, 'Draft', ''), expected.slice(0, 30));
    assert.deepEqual(await quiet(cards[5]), untouched, 'sorting is no change of the post');
    // In a filtered column: directly below the card above it on the screen
    await patch(cards[10], { profileId: profile.id });
    assert.deepEqual(await idsOf(t, ADMIN, 'Draft', `profileId=${profile.id}`), [cards[10], a]);
    await place(200, cards[33], cards[10]);
    moveInModel(cards[33], cards[10]);
    assert.deepEqual(await idsOf(t, ADMIN, 'Draft'), expected);
    // Into another column, between two cards
    for (const id of [cards[1], cards[3], cards[6]]) await patch(id, { statusId: ready });
    assert.deepEqual(await idsOf(t, ADMIN, 'Approved'), [cards[6], cards[3], cards[1]]);
    await place(200, cards[6], cards[3], ready);
    assert.deepEqual(await idsOf(t, ADMIN, 'Approved'), [cards[3], cards[6], cards[1]]);

    // 6. What arrives is on top
    const top = async (name: string) => (await idsOf(t, ADMIN, name))[0];
    const fresh = (await t.makePost(TEAM_MEMBER)).id;
    assert.equal(await top('Draft'), fresh);
    await patch(cards[12], { text: 'Another text' });
    assert.equal(await top('Draft'), fresh, 'saving text does not move a card');
    await t.call(200, ADMIN, 'POST', `posts/${b}/approval/override`, { revision: (await t.get(ADMIN, b)).revision, reason: 'x' });
    assert.equal(await top('Approved'), b);
    await t.decide(CONTENT_MANAGER, byAdmin, 'CHANGES_REQUESTED', 'Shorter');
    assert.equal(await top('Draft'), byAdmin);
    await t.call(200, ADMIN, 'POST', `posts/${cards[15]}/archive`);
    assert.ok(!(await idsOf(t, ADMIN, 'Draft')).includes(cards[15]));
    const gone = cards[15];

    // 7. Who may sort, and places that are not there
    await place(200, byAdmin, fresh);
    assert.equal(await top('Draft'), fresh, 'the card of someone else');
    await place(403, byAdmin, null, draft, CLIENT);
    const [foreign] = await postsService.createMany(
      { userId: stranger.users.OWNER.id, role: 'OWNER' }, stranger.workspaceId, [{ origin: 'MANUAL', text: 'X' }]
    );
    const order = await idsOf(t, ADMIN, 'Draft');
    for (const belowId of [cards[1], gone, foreign, 'gone']) {
      const answer = await place(409, cards[20], belowId);
      assert.equal(answer.post.id, cards[20]);
    }
    await place(400, cards[20], cards[20]);
    await place(409, cards[20], null, ready);
    await place(409, gone, null);
    await place(404, foreign, null);
    assert.deepEqual(await idsOf(t, ADMIN, 'Draft'), order);
    await t.call(200, ADMIN, 'POST', `posts/${gone}/unarchive`);
    assert.equal(await top('Draft'), gone);

    // 8. Again and again into the same place
    const { statuses: more } = await t.call(201, ADMIN, 'POST', 'statuses', { group: 'PREPARING', name: 'Full', color: COLOR });
    const full = more.find((status: any) => status.name === 'Full').id;
    const many = await make(Array.from({ length: 102 }, (_, i) => `Many ${i}`));
    await prisma.$transaction(
      many.map((id, i) => prisma.post.update({ where: { id }, data: { statusId: full, boardRank: 1_000_000 - i } }))
    );
    const ranks = async () =>
      new Map((await prisma.post.findMany({ where: { statusId: full } })).map((post) => [post.id, post.boardRank]));
    expected = [...many];
    let renumbered = 0;
    let last = await ranks();
    for (const id of many.slice(2)) {
      await place(200, id, many[0], full);
      moveInModel(id, many[0]);
      const now = await ranks();
      if ([...now].some(([other, rank]) => other !== id && rank !== last.get(other))) renumbered += 1;
      last = now;
      assert.deepEqual([...now].sort((x, y) => y[1] - x[1]).map(([one]) => one), expected);
    }
    assert.deepEqual(await idsOf(t, ADMIN, 'Full'), expected);
    assert.equal(new Set(last.values()).size, many.length, 'every card has a place of its own');
    assert.ok(renumbered >= 1 && renumbered < 20, `numbered anew ${renumbered} times`);

    // 9. Three people at once, in a gap that has no room left
    const base = `${t.api}/workspaces/${t.workspaceId}`;
    for (let i = 0; i < 20; i += 1) {
      const [anchor, next, one, two] = await idsOf(t, ADMIN, 'Full');
      if (i % 2) await prisma.post.update({ where: { id: next }, data: { boardRank: (await ranks()).get(anchor)! - 0.001 } });
      const { revision } = await t.get(ADMIN, anchor);
      const results = await Promise.all([
        callAs(base, TEAM_MEMBER, 'POST', `posts/${one}/place`, { statusId: full, belowId: anchor }),
        callAs(base, CONTENT_MANAGER, 'POST', `posts/${two}/place`, { statusId: full, belowId: anchor }),
        callAs(base, ADMIN, 'PATCH', `posts/${anchor}`, { revision, statusId: draft }),
      ]);
      assert.equal(results[2].status, 200);
      for (const { status } of results) assert.ok([200, 409].includes(status), String(status));
      const seen = await Promise.all([ADMIN, TEAM_MEMBER].map((user) => idsOf(t, user, 'Full')));
      assert.deepEqual(seen[0], seen[1]);
      assert.equal(new Set(seen[0]).size, many.length - i - 1);
      assert.equal(await top('Draft'), anchor);
    }
  } finally {
    await t.stop();
    await stranger.remove();
  }
}

runSpec('board.db.spec', async () => {
  const [on, off] = await Promise.all([dropsAreTrue(true), dropsAreTrue(false), columnsAndPlaces()]);
  // Every answer the board can give was tried. The two others need a published post, or a step added later
  const expected = ['MOVE', 'REQUEST', 'EDIT', 'SKIP', 'OVERRIDE', 'NOT_YOURS', 'NEEDS_APPROVAL', 'IS_APPROVED', 'STEP_BACK', 'NO_SKIP', 'ONLY_BY_POSTING'];
  assert.deepEqual([...new Set([...on, ...off])].sort(), expected.sort());
});
