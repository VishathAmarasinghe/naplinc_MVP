import type { Board } from '../../services/postsService';

export type CardBox = { id: string; top: number; bottom: number };

/**
 * Where a card lands when it is dropped at this height: directly below the answered card, or null for
 * the top. The dragged card itself does not count.
 */
export function placeAt(boxes: CardBox[], pointerY: number, draggedId?: string): string | null {
  const above = boxes.filter(({ id, top, bottom }) => id !== draggedId && (top + bottom) / 2 < pointerY);
  return above.at(-1)?.id ?? null;
}

/** The card directly above this one; null when it is on top. */
export function cardAbove(cards: { id: string }[], id: string): string | null {
  return cards[cards.findIndex((card) => card.id === id) - 1]?.id ?? null;
}

/** The board with one card in another place, before the server has answered. */
export function withCardAt(board: Board, cardId: string, statusId: string, belowId: string | null): Board {
  const card = board.columns.flatMap((column) => column.cards).find(({ id }) => id === cardId);
  const target = board.columns.find(({ id }) => id === statusId);
  if (!card || !target) return board;
  return {
    columns: board.columns.map((column) => {
      const had = column.cards.some(({ id }) => id === cardId);
      const cards = column.cards.filter(({ id }) => id !== cardId);
      const gets = column.id === statusId;
      if (!had && !gets) return column;
      if (gets) {
        const { id, group, name, color } = column;
        cards.splice(cards.findIndex((one) => one.id === belowId) + 1, 0, { ...card, status: { id, group, name, color } });
      }
      return { ...column, cards, total: column.total - Number(had) + Number(gets) };
    }),
  };
}
