'use client';

import * as React from 'react';
import Link from 'next/link';
import { Button, buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { BoardColumn as Column } from '@/services/postsService';
import { StatusDot } from '../StatusDot';

/** Where the dragged card would land. */
const DropLine = ({ className }: { className: string }) => (
  <span aria-hidden className={cn('pointer-events-none absolute inset-x-0 z-2 h-0.5 rounded-full bg-primary', className)} />
);

export function BoardColumn({
  column,
  drop,
  landing,
  isOver,
  listRef,
  onDragEnter,
  onDragOver,
  onDrop,
  onShowMore,
  allHref,
  renderCard,
}: {
  column: Column;
  /** What dropping the dragged card here does, or why it is refused. Null while nothing is dragged. */
  drop: { text: string; accepts: boolean } | null;
  /** The card above the place where it would land, null for the top; undefined for no place. */
  landing: string | null | undefined;
  isOver: boolean;
  listRef: (list: HTMLElement | null) => void;
  onDragEnter: (e: React.DragEvent) => void;
  onDragOver: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent) => void;
  onShowMore: (() => void) | null;
  /** The list of all posts in this status, for a column that is longer than the board can show. */
  allHref: string;
  renderCard: (index: number) => React.ReactNode;
}) {
  const { cards, total } = column;
  const titleId = React.useId();
  return (
    <section
      aria-labelledby={titleId}
      onDragEnter={onDragEnter}
      onDragOver={onDragOver}
      onDrop={onDrop}
      className={cn(
        'relative flex w-[85%] shrink-0 snap-center flex-col rounded-xl border bg-muted/50 sm:w-auto sm:max-w-96 sm:min-w-56 sm:flex-1 sm:basis-0',
        drop?.accepts && 'border-primary/40',
        drop?.accepts && isOver && 'bg-accent',
        drop && !drop.accepts && 'opacity-60',
      )}
    >
      <h2 id={titleId} className="flex items-center gap-2 px-3 py-2.5 text-sm font-semibold">
        <StatusDot color={column.color} />
        <span className="min-w-0 truncate" title={column.name}>
          {column.name}
        </span>
        <span className="font-normal text-muted-foreground" aria-label={total === 1 ? '1 post' : `${total} posts`}>
          {total}
        </span>
      </h2>
      <div ref={listRef} className="min-h-16 flex-1 overflow-y-auto overscroll-contain px-2 pb-2">
        <ul className="relative flex flex-col gap-2 pt-1">
          {landing === null ? <DropLine className="top-0" /> : null}
          {cards.map((card, i) => (
            <li key={card.id} data-card-id={card.id} className="relative">
              {renderCard(i)}
              {landing === card.id ? <DropLine className="-bottom-1.25" /> : null}
            </li>
          ))}
        </ul>
        {total > cards.length && cards.length ? (
          onShowMore ? (
            <Button variant="ghost" size="sm" className="mt-2 w-full" onClick={onShowMore}>
              Show more
            </Button>
          ) : (
            <Link href={allHref} className={buttonVariants({ variant: 'ghost', size: 'sm', className: 'mt-2 w-full' })}>
              See all in Posts
            </Link>
          )
        ) : null}
      </div>
      {drop ? (
        <p
          className={cn(
            'pointer-events-none absolute inset-x-2 bottom-2 z-3 rounded-md px-2 py-1 text-center text-xs font-medium shadow-sm',
            drop.accepts ? 'bg-primary text-primary-foreground' : 'bg-foreground text-background',
          )}
        >
          {drop.text}
        </p>
      ) : null}
    </section>
  );
}
