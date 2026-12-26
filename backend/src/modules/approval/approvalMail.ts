import { renderMail, type Mail, type MailBlock } from '../../shared/mail/mailTemplate';
import { excerptOf } from '../posts/postRecords';
import { LINK_DAYS } from './approvalRules';

const POST_EXCERPT_LENGTH = 280;

export type PostInMail = {
  /** Whose name stands above the post on LinkedIn. */
  authorName: string;
  text: string;
  images: number;
  pdfTitle: string | null;
};

export type ReviewMailInput = {
  requestedBy: string;
  note: string | null;
  dueAt: Date | null;
  post: PostInMail;
  url: string;
};

const DEADLINE = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'UTC',
});
/** Workspaces have no time zone yet, so the zone is always written out. */
export const formatDeadline = (date: Date) => `${DEADLINE.format(date)} UTC`;

const postBlock = ({ authorName, text, images, pdfTitle }: PostInMail): MailBlock => ({
  kind: 'post',
  author: authorName,
  text: excerptOf(text.trim(), POST_EXCERPT_LENGTH),
  media: pdfTitle !== null ? `With a PDF: ${pdfTitle || 'Document'}` : images ? `With ${images} image${images > 1 ? 's' : ''}` : null,
});

const REVIEW_FOOTER = `This link is personal and works for ${LINK_DAYS} days, or until the review ends. You need no account. Whoever has the link can answer, so please do not forward this email.`;

function reviewBlocks({ note, dueAt, post, requestedBy, url }: ReviewMailInput): MailBlock[] {
  return [
    ...(note ? [{ kind: 'quote', label: `Note from ${requestedBy}`, text: note } as const] : []),
    ...(dueAt ? [{ kind: 'facts', rows: [['Please answer by', formatDeadline(dueAt)]] } as MailBlock] : []),
    postBlock(post),
    { kind: 'button', label: 'Review the post', url },
  ];
}

export function requestMail(input: ReviewMailInput): Mail {
  return renderMail({
    subject: `${input.requestedBy} asks you to review a LinkedIn post`,
    preview: input.note ?? input.post.text.slice(0, 120),
    heading: 'A post waits for your review',
    blocks: [
      {
        kind: 'text',
        text: [{ strong: input.requestedBy }, ' asks you to approve this LinkedIn post, or to say what should change.'],
      },
      ...reviewBlocks(input),
    ],
    footer: REVIEW_FOOTER,
  });
}

export function reminderMail(input: ReviewMailInput, kind: 'AGAIN' | 'DAY_BEFORE' | 'DUE'): Mail {
  const [subject, heading] = {
    AGAIN: ['Reminder: a LinkedIn post waits for your review', 'This post still waits for your review'],
    DAY_BEFORE: ['One day left to review a LinkedIn post', 'One day left to review this post'],
    DUE: ['The deadline to review a LinkedIn post has passed', 'The deadline for this review has passed'],
  }[kind];
  return renderMail({
    subject,
    preview: `${input.requestedBy} waits for your answer.`,
    heading,
    blocks: [
      {
        kind: 'text',
        text: [
          { strong: input.requestedBy },
          kind === 'DUE' ? ' still needs your answer. The post stays in review until then.' : ' waits for your answer.',
        ],
      },
      ...reviewBlocks(input),
    ],
    footer: REVIEW_FOOTER,
  });
}

export function cancelledMail(input: { actorName: string; post: PostInMail }): Mail {
  return renderMail({
    subject: 'Your review of a LinkedIn post is no longer needed',
    preview: 'There is nothing left for you to do.',
    heading: 'This review was ended',
    blocks: [
      {
        kind: 'text',
        text: [
          { strong: input.actorName },
          ' ended the review of this post. There is nothing left for you to do. If the post changes and needs your approval, you will get a new email.',
        ],
      },
      postBlock(input.post),
    ],
    footer: 'You get this email because you were asked to review the post. Its earlier links no longer work.',
  });
}

const AUTHOR_FOOTER = 'You get this email because you wrote the post.';

export function approvedMail(input: { actorName: string; withoutReview: boolean; post: PostInMail; url: string }): Mail {
  return renderMail({
    subject: 'Your LinkedIn post is approved',
    preview: `${input.actorName} approved it.`,
    heading: 'Your post is approved',
    blocks: [
      {
        kind: 'text',
        text: [
          { strong: input.actorName },
          input.withoutReview ? ' approved your post without a review.' : ' gave the last approval that was needed.',
        ],
      },
      postBlock(input.post),
      { kind: 'button', label: 'Open the post', url: input.url },
    ],
    footer: AUTHOR_FOOTER,
  });
}

export function changesMail(input: { actorName: string; comment: string; post: PostInMail; url: string }): Mail {
  return renderMail({
    subject: `${input.actorName} asks for changes to your post`,
    preview: input.comment.slice(0, 120),
    heading: 'Your post needs changes',
    blocks: [
      { kind: 'text', text: [{ strong: input.actorName }, ' reviewed your post and asks for changes.'] },
      { kind: 'quote', label: 'What should change', text: input.comment },
      postBlock(input.post),
      { kind: 'button', label: 'Open the post', url: input.url },
      { kind: 'text', text: 'You can edit the post again. When it is ready, request approval once more.' },
    ],
    footer: AUTHOR_FOOTER,
  });
}

export function stoppedMail(input: { stepName: string; post: PostInMail; url: string }): Mail {
  return renderMail({
    subject: 'The review of your LinkedIn post has stopped',
    preview: `Nobody is left to ask in ${input.stepName}.`,
    heading: 'The review of your post has stopped',
    blocks: [
      {
        kind: 'text',
        text: [
          'Nobody is left to ask in ',
          { strong: input.stepName },
          ', so the post is back in your drafts. Request approval again and choose someone for this step.',
        ],
      },
      postBlock(input.post),
      { kind: 'button', label: 'Open the post', url: input.url },
    ],
    footer: AUTHOR_FOOTER,
  });
}
