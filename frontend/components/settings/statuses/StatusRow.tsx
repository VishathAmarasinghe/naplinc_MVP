import { ArrowDownIcon, ArrowUpIcon, PenLineIcon, Trash2Icon } from 'lucide-react';
import { StatusDot } from '@/components/posts/StatusDot';
import { Button } from '@/components/ui/button';
import type { WorkspaceStatus } from '@/services/statusesService';

export const postCount = (count: number) => (count === 1 ? '1 post' : `${count} posts`);

/** One status with its buttons. A button without a function is disabled; the page says why. */
export function StatusRow({
  status,
  canChange,
  onUp,
  onDown,
  onEdit,
  onDelete,
}: {
  status: WorkspaceStatus;
  canChange: boolean;
  onUp: (() => void) | null;
  onDown: (() => void) | null;
  onEdit: (() => void) | null;
  onDelete: (() => void) | null;
}) {
  const button = (label: string, icon: React.ReactNode, onClick: (() => void) | null) => (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={`${label} ${status.name}`}
      disabled={!onClick}
      onClick={() => onClick?.()}
    >
      {icon}
    </Button>
  );
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
      <StatusDot color={status.color} />
      <span className="min-w-24 flex-1 text-sm font-medium wrap-break-word">{status.name}</span>
      <span className="text-sm text-muted-foreground">{postCount(status.posts)}</span>
      {canChange ? (
        <span className="flex">
          {button('Move up:', <ArrowUpIcon />, onUp)}
          {button('Move down:', <ArrowDownIcon />, onDown)}
          {button('Change', <PenLineIcon />, onEdit)}
          {button('Delete', <Trash2Icon />, onDelete)}
        </span>
      ) : null}
    </li>
  );
}
