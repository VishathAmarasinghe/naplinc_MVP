import type { PostStatusGroup } from '@prisma/client';

export const STATUSES_MAX = 12;
export const STATUS_NAME_MAX = 40;
export const GROUP_ORDER: PostStatusGroup[] = ['PREPARING', 'REVIEW', 'READY', 'PUBLISHED'];

type Status = { id: string; group: PostStatusGroup; name: string };

/** By group, then in the order that the workspace chose. */
export function inBoardOrder<T extends { group: PostStatusGroup; sequence: number }>(statuses: T[]): T[] {
  return [...statuses].sort(
    (a, b) => GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group) || a.sequence - b.sequence
  );
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

function nameProblem(others: Status[], input: string): string | null {
  const name = input.trim();
  if (!name) return 'Give the status a name.';
  if (name.length > STATUS_NAME_MAX) return `The name can be at most ${STATUS_NAME_MAX} characters long.`;
  if (/[\p{Cc}\u2028\u2029]/u.test(name)) return 'The name must be on one line.';
  const taken = others.find((status) => sameName(status.name, name));
  return taken ? `There is already a status with the name ${taken.name}.` : null;
}

/** "2 posts are in review. …" */
const inReview = (posts: number) =>
  posts === 1
    ? '1 post is in review. Wait for it, or end its review first.'
    : `${posts} posts are in review. Wait for them, or end their reviews first.`;

/** Why this status cannot be added, as a sentence for the user. The same for the others below. */
export function addProblem(statuses: Status[], group: PostStatusGroup, name: string): string | null {
  if (group === 'PUBLISHED') return 'There can be only one status for published posts.';
  if (statuses.length >= STATUSES_MAX) return `${STATUSES_MAX} is the most a workspace can have.`;
  return nameProblem(statuses, name);
}

export function renameProblem(statuses: Status[], id: string, name: string): string | null {
  return nameProblem(statuses.filter((status) => status.id !== id), name);
}

export function orderProblem(
  statuses: Status[],
  group: PostStatusGroup,
  statusIds: string[],
  /** How many reviews are open in the workspace. */
  openRounds: number
): string | null {
  if (group === 'REVIEW' && openRounds) return inReview(openRounds);
  const own = statuses.filter((status) => status.group === group);
  const sent = new Set(statusIds);
  const same = sent.size === statusIds.length && sent.size === own.length && own.every(({ id }) => sent.has(id));
  return same ? null : 'The statuses have changed. Load the page again.';
}

export function deleteProblem(
  statuses: Status[],
  id: string,
  /** `inOpenReview`: how many open reviews have this status as a step. */
  { posts, inOpenReview, moveTo }: { posts: number; inOpenReview: number; moveTo?: string }
): string | null {
  const { group } = statuses.find((status) => status.id === id)!;
  const others = statuses.filter((status) => status.group === group && status.id !== id);
  if (!others.length) return 'This is the last status of its group. Every group needs at least one.';
  if (group === 'PUBLISHED') return 'The status for Published posts cannot be deleted.';
  if (inOpenReview) return inReview(inOpenReview);
  if (moveTo === undefined) {
    return posts
      ? `${posts === 1 ? '1 post is' : `${posts} posts are`} in this status. Choose where ${posts === 1 ? 'it goes' : 'they go'}.`
      : null;
  }
  return others.some((status) => status.id === moveTo) ? null : 'Choose another status of the same group for the posts.';
}
