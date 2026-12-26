'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Columns3Icon, PenLineIcon } from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { Spinner } from '@/components/ui/spinner';
import { useMediaQuery } from '@/hooks/use-media-query';
import { cardAbove, placeAt } from '@/lib/posts/boardPlace';
import { dropText, isAction } from '@/lib/posts/boardText';
import { cn } from '@/lib/utils';
import {
  postsService,
  type Board as BoardData,
  type BoardCard as Card,
  type BoardColumn as Column,
  type PostOptions,
} from '@/services/postsService';
import { useWorkspaceRole } from '../PostsList';
import { BoardCard } from './BoardCard';
import { BoardColumn } from './BoardColumn';
import { BoardFilters } from './BoardFilters';
import { useBoard, type BoardFilterValues, type BoardState } from './useBoard';
import { useBoardMove, type BoardMove } from './useBoardMove';

/** How near to an edge a dragged card scrolls the list, and how fast at most, in pixels. */
const EDGE = 56;
const SPEED = 14;

/** From -1 to 1: how much a list between these two edges should scroll. */
function pull(pointer: number, start: number, end: number): number {
  if (pointer < start + EDGE) return -Math.min(1, (start + EDGE - pointer) / EDGE);
  if (pointer > end - EDGE) return Math.min(1, (pointer - end + EDGE) / EDGE);
  return 0;
}

function dropOf(card: Card, column: Column): { text: string; accepts: boolean } {
  if (card.status.id === column.id) return { text: 'Drop to sort', accepts: true };
  const code = card.drops[column.id];
  return code ? { text: dropText(code, column, card), accepts: isAction(code) } : { text: 'Not possible', accepts: false };
}

function Columns({
  board,
  state,
  actions,
  filters,
}: {
  board: BoardData;
  state: BoardState;
  actions: BoardMove;
  filters: BoardFilterValues;
}) {
  const { hold } = state;
  // Fingers scroll; on a phone the menu of the card does the same
  const hasMouse = useMediaQuery('(any-pointer: fine)', true);
  const [dragged, setDragged] = React.useState<Card | null>(null);
  const [over, setOver] = React.useState<{ statusId: string; belowId: string | null } | null>(null);
  /** Set at once, unlike the state: the browser stops a drag whose element changes while it starts. */
  const dragging = React.useRef<Card | null>(null);
  const strip = React.useRef<HTMLDivElement>(null);
  const lists = React.useRef(new Map<string, HTMLElement>());
  const scrolling = React.useRef<{ list: HTMLElement | null; x: number; y: number }>({ list: null, x: 0, y: 0 });

  React.useEffect(() => {
    if (!dragged) return;
    let frame = requestAnimationFrame(function step() {
      const { list, x, y } = scrolling.current;
      if (y) list?.scrollBy(0, y * SPEED);
      if (x) strip.current?.scrollBy(x * SPEED, 0);
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [dragged]);

  const start = (e: React.DragEvent, card: Card) => {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', card.text);
    dragging.current = card;
    scrolling.current = { list: null, x: 0, y: 0 };
    hold('drag', true);
    setTimeout(() => {
      if (dragging.current === card) setDragged(card);
    });
  };
  const end = () => {
    dragging.current = null;
    setDragged(null);
    setOver(null);
    hold('drag', false);
  };

  const placeIn = (column: Column, card: Card, pointerY: number): string | null => {
    const items = lists.current.get(column.id)?.querySelectorAll<HTMLElement>('[data-card-id]') ?? [];
    const boxes = [...items].map((item) => {
      const { top, bottom } = item.getBoundingClientRect();
      return { id: item.dataset.cardId!, top, bottom };
    });
    return placeAt(boxes, pointerY, card.id);
  };

  const dragOverStrip = (e: React.DragEvent) => {
    if (!dragging.current || !strip.current) return;
    const { left, right } = strip.current.getBoundingClientRect();
    scrolling.current.x = pull(e.clientX, left, right);
    // Reached only between the columns, where nothing can be dropped
    if (e.target === strip.current) {
      scrolling.current.y = 0;
      setOver(null);
    }
  };

  const dragOverColumn = (e: React.DragEvent, column: Column) => {
    const card = dragging.current;
    if (!card) return;
    const list = lists.current.get(column.id) ?? null;
    if (list) {
      const { top, bottom } = list.getBoundingClientRect();
      scrolling.current.list = list;
      scrolling.current.y = pull(e.clientY, top, bottom);
    }
    if (!dropOf(card, column).accepts) {
      setOver(null);
      return;
    }
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    const belowId = placeIn(column, card, e.clientY);
    setOver((present) =>
      present?.statusId === column.id && present.belowId === belowId ? present : { statusId: column.id, belowId },
    );
  };

  /** While a list scrolls, cards pass under a still pointer. A drop on one that was not accepted here is lost. */
  const dragEnterColumn = (e: React.DragEvent, column: Column) => {
    const card = dragging.current;
    if (card && dropOf(card, column).accepts) e.preventDefault();
  };

  const drop = (e: React.DragEvent, column: Column) => {
    const card = dragging.current;
    if (!card || !dropOf(card, column).accepts) return;
    e.preventDefault();
    actions.move(card, column, placeIn(column, card, e.clientY));
    end();
  };

  /** No line where the card is already. */
  const landingIn = (column: Column): string | null | undefined => {
    if (!dragged || over?.statusId !== column.id) return undefined;
    const isSame = column.id === dragged.status.id && cardAbove(column.cards, dragged.id) === over.belowId;
    return isSame ? undefined : over.belowId;
  };

  const allHref = (column: Column) => {
    const query = new URLSearchParams({ statusId: column.id });
    if (filters.authorId) query.set('authorId', filters.authorId);
    if (filters.profileId) query.set('profileId', filters.profileId);
    return `/posts?${query}`;
  };

  return (
    <div
      ref={strip}
      onDragOver={dragOverStrip}
      aria-busy={state.isOld}
      className={cn(
        'flex min-h-0 flex-1 snap-x snap-mandatory items-stretch gap-3 overflow-x-auto pb-2 sm:snap-none',
        state.isOld && 'opacity-60',
      )}
    >
      {board.columns.map((column) => (
        <BoardColumn
          key={column.id}
          column={column}
          drop={dragged && dropOf(dragged, column)}
          landing={landingIn(column)}
          isOver={over?.statusId === column.id}
          listRef={(list) => {
            if (list) lists.current.set(column.id, list);
            else lists.current.delete(column.id);
          }}
          onDragEnter={(e) => dragEnterColumn(e, column)}
          onDragOver={(e) => dragOverColumn(e, column)}
          onDrop={(e) => drop(e, column)}
          onShowMore={state.canShowMore ? state.showMore : null}
          allHref={allHref(column)}
          renderCard={(index) => {
            const card = column.cards[index];
            return (
              <BoardCard
                card={card}
                column={column}
                columns={board.columns}
                index={index}
                actions={actions}
                onOpenChange={(open) => hold('menu', open)}
                isDragged={dragged?.id === card.id}
                draggable={hasMouse && !actions.busy}
                onDragStart={(e) => start(e, card)}
                onDragEnd={end}
              />
            );
          }}
        />
      ))}
    </div>
  );
}

function Board({ workspaceId }: { workspaceId: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const filters: BoardFilterValues = {
    authorId: params.get('authorId') ?? undefined,
    profileId: params.get('profileId') ?? undefined,
    waiting: params.get('waiting') === 'true' || undefined,
  };
  const state = useBoard(workspaceId, filters);
  const actions = useBoardMove(workspaceId, state);
  const [options, setOptions] = React.useState<PostOptions | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    postsService.options(workspaceId).then(
      (next) => !cancelled && setOptions(next),
      () => {}, // The board itself says what is wrong
    );
    return () => {
      cancelled = true;
    };
  }, [workspaceId]);

  const setFilters = (change: BoardFilterValues) => {
    const next = new URLSearchParams(window.location.search);
    for (const [name, value] of Object.entries(change)) {
      if (value) next.set(name, String(value));
      else next.delete(name);
    }
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  const { board, error, refresh } = state;
  const isFiltered = Object.values(filters).some(Boolean);
  let body: React.ReactNode;
  if (error) {
    body = (
      <Empty className="border">
        <EmptyHeader>
          <EmptyTitle>The board could not be loaded</EmptyTitle>
          <EmptyDescription>{error}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button variant="outline" onClick={() => void refresh()}>
            Try again
          </Button>
        </EmptyContent>
      </Empty>
    );
  } else if (!board) {
    body = (
      <div className="flex justify-center py-16" role="status" aria-label="Loading the board">
        <Spinner className="size-6 text-primary" />
      </div>
    );
  } else if (!isFiltered && !state.isOld && board.columns.every((column) => !column.total)) {
    body = (
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <PenLineIcon />
          </EmptyMedia>
          <EmptyTitle>No posts yet</EmptyTitle>
          <EmptyDescription>Everything you write or generate is shown here by its status.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Link href="/posts/new" className={buttonVariants()}>
            Write post
          </Link>
        </EmptyContent>
      </Empty>
    );
  } else {
    body = <Columns board={board} state={state} actions={actions} filters={filters} />;
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <BoardFilters filters={filters} options={options} onChange={setFilters} />
      {body}
      {actions.dialogs}
    </div>
  );
}

/** The posts of the active workspace, one column per status. */
export function BoardPage() {
  const { workspaceId, isClient } = useWorkspaceRole();
  if (!workspaceId) return null;
  if (isClient) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Columns3Icon />
          </EmptyMedia>
          <EmptyTitle>The board is for the team</EmptyTitle>
          <EmptyDescription>Posts that need your review are in “Waiting for me”.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Link href="/approvals" className={buttonVariants({ variant: 'outline' })}>
            Waiting for me
          </Link>
        </EmptyContent>
      </Empty>
    );
  }
  return <Board key={workspaceId} workspaceId={workspaceId} />;
}
