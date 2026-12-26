import assert from 'node:assert/strict';
import {
  canEditPost,
  contentLock,
  DEFAULT_STATUSES,
  mediaProblem,
  moveProblem,
  needsVersion,
  type PostContent,
} from './postRules';

const content = (text: string, media: PostContent['media'] = []): PostContent => ({
  text,
  media,
  mediaTitle: null,
  profileId: null,
});
const image = { assetId: 'a', altText: '' };

assert.equal(canEditPost('CONTENT_MANAGER', false), true);
assert.equal(canEditPost('TEAM_MEMBER', true), true);
assert.equal(canEditPost('TEAM_MEMBER', false), false);
assert.equal(canEditPost('CLIENT', true), false);

assert.equal(mediaProblem([], null), null);
assert.equal(mediaProblem(Array(20).fill('image/png'), null), null);
assert.match(mediaProblem(Array(21).fill('image/png'), null)!, /20/);
assert.equal(mediaProblem(['application/pdf'], 'Guide'), null);
assert.match(mediaProblem(['application/pdf'], ' ')!, /title/);
assert.match(mediaProblem(['application/pdf', 'application/pdf'], 'x')!, /one PDF/);
assert.match(mediaProblem(['image/png', 'application/pdf'], 'x')!, /either/);
assert.match(mediaProblem(['image/webp'], null)!, /JPG, PNG or GIF/);

assert.equal(moveProblem('READY', 'PREPARING', content(''), false), null);
assert.equal(moveProblem('PREPARING', 'READY', content('', [image]), false), null);
assert.match(moveProblem('PREPARING', 'READY', content('  '), false)!, /empty/);
assert.match(moveProblem('PREPARING', 'READY', content('x'.repeat(3001)), false)!, /3,000/);
assert.match(moveProblem('PREPARING', 'READY', content('x'.repeat(3001), [image]), false)!, /3,000/);

const hi = content('Hi');
assert.equal(moveProblem('PREPARING', 'READY', hi, false), null);
assert.match(moveProblem('PREPARING', 'READY', hi, true)!, /needs approval/);
assert.match(moveProblem('PREPARING', 'READY', content(''), false)!, /empty/);
assert.equal(moveProblem('PREPARING', 'PREPARING', content(''), true), null);
assert.equal(moveProblem('READY', 'READY', hi, true), null);
assert.equal(moveProblem('READY', 'PREPARING', hi, false), null);
assert.match(moveProblem('READY', 'PREPARING', hi, true)!, /Edit/);
for (const required of [true, false]) {
  assert.match(moveProblem('PREPARING', 'REVIEW', hi, required)!, /Request approval/);
  for (const to of ['PREPARING', 'REVIEW', 'READY'] as const) {
    assert.match(moveProblem('REVIEW', to, hi, required)!, /in review/);
  }
  assert.ok(moveProblem('READY', 'PUBLISHED', hi, required));
  assert.ok(moveProblem('PUBLISHED', 'PREPARING', hi, required));
}
assert.equal(contentLock('PREPARING', true), null);
assert.equal(contentLock('REVIEW', false), 'REVIEW');
assert.equal(contentLock('READY', true), 'APPROVED');
assert.equal(contentLock('READY', false), null);

const now = new Date('2026-12-26T10:00:00Z');
const minutesAgo = (n: number) => new Date(now.getTime() - n * 60_000);
assert.equal(needsVersion(null, content('a'), now), true);
assert.equal(needsVersion({ createdAt: minutesAgo(9), content: content('a') }, content('b'), now), false);
assert.equal(needsVersion({ createdAt: minutesAgo(10), content: content('a') }, content('b'), now), true);
assert.equal(needsVersion({ createdAt: minutesAgo(60), content: content('a') }, content('a'), now), false);
// Someone else's text is always kept, however young the last version is
assert.equal(needsVersion({ createdAt: minutesAgo(1), content: content('a') }, content('b'), now, true), true);
assert.equal(needsVersion({ createdAt: minutesAgo(1), content: content('a') }, content('a'), now, true), false);
// The database returns the keys in another order
assert.equal(
  needsVersion(
    { createdAt: minutesAgo(60), content: content('a', [{ altText: '', assetId: 'a' }]) },
    content('a', [image]),
    now
  ),
  false
);

assert.deepEqual(
  DEFAULT_STATUSES.map((s) => [s.group, s.name]),
  [
    ['PREPARING', 'Draft'],
    ['REVIEW', 'In review'],
    ['READY', 'Approved'],
    ['PUBLISHED', 'Published'],
  ]
);

console.log('postRules.spec: ok');
