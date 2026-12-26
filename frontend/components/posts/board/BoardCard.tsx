'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArchiveIcon,
  ArrowDownIcon,
  ArrowUpIcon,
  ArrowUpToLineIcon,
  EllipsisVerticalIcon,
  ExternalLinkIcon,
  MessageSquareIcon,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { formatDeadline } from '@/lib/posts/approvalText';
import { dropText, isAction } from '@/lib/posts/boardText';
import { postTitle } from '@/lib/posts/postText';
import { cn } from '@/lib/utils';
import type { BoardCard as Card, BoardColumn } from '@/services/postsService';
import { ApprovalBadge } from '../approval/ApprovalBadge';
import { StatusDot } from '../StatusDot';
import { cardMenuId, type BoardMove } from './useBoardMove';

/** Everything that dragging does, for the keyboard and the phone. */
function CardMenu({
  card,
  column,
  columns,
  index,
  actions,
  onOpenChange,
}: {
  card: Card;
  column: BoardColumn;
  columns: BoardColumn[];
  index: number;
  actions: BoardMove;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const { cards } = column;
  const sortTo = (belowId: string | null) => actions.move(card, column, belowId);
  return (
    <DropdownMenu onOpenChange={onOpenChange}>
      <DropdownMenuTrigger
        render={
          <Button
            id={cardMenuId(card.id)}
            variant="ghost"
            size="icon-xs"
            className="relative z-1 -my-0.5 ml-auto"
            aria-label={`More for ${postTitle(card.text)}`}
          />
        }
      >
        <EllipsisVerticalIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuItem onClick={() => router.push(`/posts/${card.id}`)}>
          <ExternalLinkIcon /> Open
        </DropdownMenuItem>
        {card.canEdit ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuLabel>Move to</DropdownMenuLabel>
              {columns
                .filter((status) => status.id !== column.id)
                .map((status) => {
                  const code = card.drops[status.id];
                  const text = code && dropText(code, status, card);
                  return (
                    <DropdownMenuItem
                      key={status.id}
                      disabled={!code || !isAction(code) || actions.busy}
                      onClick={() => actions.move(card, status, null)}
                    >
                      <StatusDot color={status.color} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{status.name}</span>
                        {code === 'MOVE' || !text ? null : (
                          <span className="block text-xs text-muted-foreground">{text}</span>
                        )}
                      </span>
                    </DropdownMenuItem>
                  );
                })}
            </DropdownMenuGroup>
          </>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          disabled={index === 0 || actions.busy}
          onClick={() => sortTo(cards[index - 2]?.id ?? null)}
        >
          <ArrowUpIcon /> Move up
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={index === cards.length - 1 || actions.busy}
          onClick={() => sortTo(cards[index + 1].id)}
        >
          <ArrowDownIcon /> Move down
        </DropdownMenuItem>
        <DropdownMenuItem disabled={index === 0 || actions.busy} onClick={() => sortTo(null)}>
          <ArrowUpToLineIcon /> To the top
        </DropdownMenuItem>
        {card.canEdit ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem disabled={actions.busy} onClick={() => actions.archive(card)}>
              <ArchiveIcon /> Archive
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function BoardCard({
  isDragged,
  draggable,
  onDragStart,
  onDragEnd,
  ...menu
}: React.ComponentProps<typeof CardMenu> & {
  isDragged: boolean;
  draggable: boolean;
  onDragStart: (e: React.DragEvent) => void;
  onDragEnd: () => void;
}) {
  const { card } = menu;
  const { approval } = card;
  return (
    <article
      draggable={draggable}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      className={cn(
        'relative flex flex-col gap-2 rounded-lg border bg-card p-3 text-sm shadow-xs hover:border-ring/40',
        'has-[a:focus-visible]:border-ring has-[a:focus-visible]:ring-[3px] has-[a:focus-visible]:ring-ring/50',
        draggable && 'cursor-grab active:cursor-grabbing',
        isDragged && 'opacity-40',
      )}
    >
      <Link
        href={`/posts/${card.id}`}
        // The card is dragged, not its link
        draggable={false}
        className="line-clamp-3 font-medium wrap-break-word whitespace-pre-line outline-none after:absolute after:inset-0"
      >
        {card.text.trim().replace(/\n\s*\n/g, '\n') || 'Untitled post'}
      </Link>
      {card.thumbnailUrl ? (
        <img
          src={card.thumbnailUrl}
          alt=""
          draggable={false}
          loading="lazy"
          className="h-28 w-full rounded-md border object-cover"
        />
      ) : null}
      {card.waitsForMe || approval ? (
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground empty:hidden">
          {card.waitsForMe ? <Badge>Waits for you</Badge> : null}
          <ApprovalBadge approval={approval} />
          {approval?.dueAt && !approval.overdue ? <span>Due {formatDeadline(approval.dueAt)}</span> : null}
        </div>
      ) : null}
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <span className="min-w-0 truncate">
          {card.author?.name ?? 'Former member'}
          {card.profile ? ` for ${card.profile.name}` : ''}
        </span>
        {card.commentCount ? (
          <span className="flex shrink-0 items-center gap-1">
            <MessageSquareIcon className="size-3.5" aria-label="Comments" /> {card.commentCount}
          </span>
        ) : null}
        <CardMenu {...menu} />
      </div>
    </article>
  );
}
