import type { ApproverInput, PostApproval, PostDetail, PostEvent, WorkspaceRole } from '../../services/postsService';

/** The names of the Members page, highest role first. */
export const ROLE_LABEL: Record<WorkspaceRole, string> = {
  OWNER: 'Owner',
  ADMIN: 'Admin',
  CONTENT_MANAGER: 'Content Manager',
  TEAM_MEMBER: 'Team Member',
  CLIENT: 'Client',
};

const DEADLINE = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

/** "Tue, 30 Dec, 16:00", in the reader's language and time zone. */
export const formatDeadline = (iso: string) => DEADLINE.format(new Date(iso));

export const approverKey = (approver: ApproverInput) =>
  approver.kind === 'MEMBER' ? approver.userId : approver.kind === 'ROLE' ? approver.role : approver.email;

export const people = (count: number) => (count === 1 ? '1 person' : `${count} people`);

/** "Anna, Ben and Cem" */
export function listNames(names: string[]): string {
  return names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

const deadlineText = (dueAt: string | null, overdue: boolean) =>
  dueAt ? [`${overdue ? 'overdue since' : 'due'} ${formatDeadline(dueAt)}`] : [];

/** The one line below the header of a post: where its approval stands. */
export function approvalLine({ approval, status }: Pick<PostDetail, 'approval' | 'status'>): string | null {
  const { state, round } = approval;
  if (state === 'IN_REVIEW' && round) {
    const step = round.steps[round.currentStep];
    const where =
      round.steps.length > 1 ? `Step ${round.currentStep + 1} of ${round.steps.length}: ${step.name}` : 'In review';
    return [where, `${step.approved} of ${step.total} approved`, ...deadlineText(round.dueAt, round.overdue)].join(' · ');
  }
  if (state === 'IN_REVIEW') return 'In review';
  if (state === 'CHANGES_REQUESTED') {
    return round?.changes ? `${round.changes.by} asks for changes: ${round.changes.comment}` : 'Changes requested';
  }
  if (status.group !== 'READY') return null;
  if (state === 'APPROVED') return approval.required ? 'Approved. A change needs approval again.' : 'Approved';
  if (state === 'APPROVED_WITHOUT_REVIEW') {
    return approval.required ? 'Approved without review. A change needs approval.' : 'Approved without review';
  }
  return approval.required ? 'Needs approval before it can go out.' : null;
}

/** What "Edit" ends, as a question; null when it ends nothing. */
export function editWarning(approval: PostApproval): { title: string; text: string } | null {
  const { state, round } = approval;
  if (state === 'IN_REVIEW') {
    const asked = round?.steps[round.currentStep]?.reviewers.length ?? 0;
    const told = asked ? ` ${people(asked)} ${asked === 1 ? 'is' : 'are'} told that their review is no longer needed.` : '';
    return { title: 'End the review?', text: `The post goes back to your drafts.${told}` };
  }
  if (state === 'APPROVED' || state === 'APPROVED_WITHOUT_REVIEW') {
    return { title: 'Edit the approved post?', text: 'The post goes back to your drafts and needs approval again.' };
  }
  return null;
}

/** People outside the team who read what is written while this step is open. */
export function outsideReaders(approval: PostApproval): string[] {
  const { state, round } = approval;
  if (state !== 'IN_REVIEW' || !round) return [];
  return round.steps[round.currentStep].reviewers.filter((r) => r.outside || r.client).map((r) => r.name);
}

/** Who did it: a person, or a link, which may have been forwarded. */
export function eventActor({ actor, data, type }: Pick<PostEvent, 'actor' | 'data' | 'type'>): string {
  if (data.linkEmail) return `The link sent to ${data.linkEmail}`;
  if (type === 'APPROVAL_CANCELLED' && !actor) return 'Naplinc';
  return actor?.name ?? 'A former member';
}

/** What happened in the approval, as the rest of a sentence. */
export function approvalEventText({ type, data }: Pick<PostEvent, 'type' | 'data'>): string | null {
  const step = data.stepName ?? 'the review';
  switch (type) {
    case 'APPROVAL_REQUESTED':
      return `requested approval, starting with ${step}`;
    case 'STEP_APPROVED':
      return `approved in ${step}${data.to ? `. The post moved to ${data.to}` : ''}`;
    case 'CHANGES_REQUESTED':
      return `requested changes in ${step}`;
    case 'APPROVAL_CANCELLED':
      if (data.reason === 'NOBODY_LEFT') return `ended the review: nobody is left to ask in ${step}`;
      return data.reason === 'ARCHIVED' ? 'ended the review by archiving the post' : 'ended the review to edit the post';
    case 'STEP_SKIPPED':
      return `skipped ${step} and asked ${data.to}: ${data.reason}`;
    case 'APPROVED_WITHOUT_REVIEW':
      return `approved without review: ${data.reason}`;
    default:
      return null;
  }
}
