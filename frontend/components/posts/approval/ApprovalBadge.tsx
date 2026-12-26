import { Badge } from '@/components/ui/badge';
import type { PostListItem } from '@/services/postsService';

/** Where the approval of a post in a list stands, when there is something to say. */
export function ApprovalBadge({ approval }: { approval: PostListItem['approval'] }) {
  if (!approval) return null;
  if (approval.needsApproval) return <Badge variant="secondary">Needs approval</Badge>;
  if (approval.state === 'CHANGES_REQUESTED') return <Badge variant="destructive">Changes requested</Badge>;
  if (approval.state !== 'IN_REVIEW' || !approval.total) return null;
  return (
    <>
      <Badge variant="secondary">
        {approval.approved} of {approval.total} approved
      </Badge>
      {approval.overdue ? <Badge variant="destructive">Overdue</Badge> : null}
    </>
  );
}
