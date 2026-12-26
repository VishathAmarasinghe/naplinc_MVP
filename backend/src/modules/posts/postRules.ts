import type { PostStatusGroup, WorkspaceMemberRole } from '@prisma/client';
import { can } from '../workspaces/permissions';

/** LinkedIn's limit. A post must fit before it can be Ready. */
export const POST_TEXT_MAX = 3000;
/** A draft may be longer, so that a long text can be shortened instead of being cut. */
export const POST_TEXT_STORE_MAX = 10000;

export const POST_IMAGES_MAX = 20;
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif'];
const PDF = 'application/pdf';
const VERSION_INTERVAL_MS = 10 * 60_000;

export type PostContent = {
  text: string;
  media: { assetId: string; altText: string }[];
  mediaTitle: string | null;
  profileId: string | null;
};

export const DEFAULT_STATUSES: { group: PostStatusGroup; name: string; color: string; sequence: number }[] = [
  { group: 'PREPARING', name: 'Draft', color: '#64748b', sequence: 0 },
  { group: 'REVIEW', name: 'In review', color: '#d97706', sequence: 1 },
  { group: 'READY', name: 'Approved', color: '#16a34a', sequence: 2 },
  { group: 'PUBLISHED', name: 'Published', color: '#2563eb', sequence: 3 },
];

export function canEditPost(role: WorkspaceMemberRole, isAuthor: boolean): boolean {
  return can(role, 'posts.editAny') || (isAuthor && can(role, 'posts.create'));
}

/** Why these files cannot be the media of one post, as a sentence for the user. */
export function mediaProblem(mimeTypes: string[], mediaTitle: string | null): string | null {
  const pdfs = mimeTypes.filter((type) => type === PDF).length;
  if (mimeTypes.some((type) => type !== PDF && !IMAGE_TYPES.includes(type))) {
    return 'Images must be JPG, PNG or GIF. A document must be a PDF.';
  }
  if (pdfs && pdfs < mimeTypes.length) return 'A post can have either images or a PDF, not both.';
  if (pdfs > 1) return 'A post can have only one PDF.';
  if (pdfs && !mediaTitle?.trim()) return 'The PDF needs a title.';
  if (mimeTypes.length > POST_IMAGES_MAX) return `A post can have at most ${POST_IMAGES_MAX} images.`;
  return null;
}

/** Why this content cannot be approved or posted yet. */
export function readyProblem(content: PostContent): string | null {
  if (!content.text.trim() && !content.media.length) return 'The post is empty. Add text or media first.';
  if (content.text.length > POST_TEXT_MAX) return 'The text is longer than 3,000 characters. Shorten it first.';
  return null;
}

/** Why the status of a post cannot be changed by hand from one group to another. */
export function moveProblem(
  from: PostStatusGroup,
  to: PostStatusGroup,
  content: PostContent,
  approvalRequired: boolean
): string | null {
  if (from === 'PUBLISHED') return 'A published post cannot be moved.';
  if (from === 'REVIEW') return 'This post is in review. Choose Edit to change it.';
  if (to === 'REVIEW') return 'Choose Request approval to send a post to review.';
  if (to === 'PUBLISHED') return 'A post becomes Published only by posting it.';
  if (from === to) return null;
  if (to === 'READY') return approvalRequired ? 'This post needs approval first.' : readyProblem(content);
  return approvalRequired ? 'Choose Edit to change an approved post.' : null;
}

/** Why the content cannot be changed now. "Edit" takes the lock away. */
export function contentLock(group: PostStatusGroup, approvalRequired: boolean): 'REVIEW' | 'APPROVED' | null {
  if (group === 'REVIEW') return 'REVIEW';
  return group === 'READY' && approvalRequired ? 'APPROVED' : null;
}

export function sameContent(a: PostContent, b: PostContent): boolean {
  return (
    a.text === b.text &&
    a.mediaTitle === b.mediaTitle &&
    a.profileId === b.profileId &&
    a.media.length === b.media.length &&
    a.media.every((m, i) => m.assetId === b.media[i].assetId && m.altText === b.media[i].altText)
  );
}

/** Whether the present content must be kept as a version before it is changed. */
export function needsVersion(
  last: { createdAt: Date; content: PostContent } | null,
  current: PostContent,
  now: Date,
  /** It was written by someone other than the person who changes it now. */
  isForeign = false
): boolean {
  if (!last) return true;
  if (sameContent(last.content, current)) return false;
  return isForeign || now.getTime() - last.createdAt.getTime() >= VERSION_INTERVAL_MS;
}
