import { cardRoom } from "../../domain/limits";
import type { BoardId, CardId, ListId } from "../../domain/types";
import { useBoardStore } from "../../store/boardStore";
import { useEmbedStatus } from "../../store/embedStore";
import { flushPersist } from "../../store/persistBoard";
import { openWhiteboardBoard } from "./history";

/**
 * Card moves made on the gauntlet whiteboard, where a card is an object
 * picked and dragged by the whiteboard itself (not by Boardkit's own drag):
 * within a board, and from one board to another. Each board changed gets
 * one undo step in its own history (the whiteboard undoes them together),
 * and is stored at once, so whatever shows it reads it again.
 */
export interface WhiteboardCardMove {
  readonly fromBoardId: string;
  /** The cards, in the order they should end up in. */
  readonly cardIds: readonly string[];
  readonly toBoardId: string;
  readonly toListId: string;
  /** Where in the list: counts its cards without the moved ones (0 = top). */
  readonly index: number;
}

/** Opens `boardId` in the store; false when it can't be (gone, damaged). */
function open(boardId: BoardId): boolean {
  openWhiteboardBoard(boardId);
  return useBoardStore.getState().boardId === boardId && useEmbedStatus.getState().status === "ok";
}

/** Does the move. Returns the ids the cards have where they are now (a card
    moved to another board keeps its id unless that board has one with it),
    or `null` when nothing changed: already there, the list is full or gone,
    a board can't be opened. */
export function moveWhiteboardCards(move: WhiteboardCardMove): readonly string[] | null {
  const from = move.fromBoardId as BoardId;
  const to = move.toBoardId as BoardId;
  const listId = move.toListId as ListId;
  const cardIds = move.cardIds as readonly CardId[];
  if (from === to) {
    if (!open(from)) return null;
    const moved = useBoardStore.getState().placeCards(cardIds, listId, move.index);
    flushPersist();
    return moved ? cardIds : null;
  }
  // To another board: checked first, so a card never leaves one board
  // without arriving on the other.
  if (!open(from)) return null;
  const source = useBoardStore.getState();
  const inLists = new Set(source.listOrder.flatMap((id) => source.cardOrder[id] ?? []));
  const cards = cardIds.filter((id, i) => inLists.has(id) && cardIds.indexOf(id) === i).map((id) => source.cards[id]);
  if (cards.length === 0 || !open(to)) return null;
  const target = useBoardStore.getState();
  const order = target.cardOrder[listId];
  if (!order || !target.listOrder.includes(listId) || cards.length > cardRoom(order)) return null;
  const ids = target.insertCards(listId, move.index, cards);
  if (!ids) return null;
  flushPersist();
  if (!open(from)) return ids;
  useBoardStore.getState().removeCards(cards.map((card) => card.id));
  flushPersist();
  return ids;
}

/** How many more cards a list can take; 0 when the board or list can't be
    read. */
export function whiteboardListRoom(boardId: string, listId: string): number {
  if (!open(boardId as BoardId)) return 0;
  const state = useBoardStore.getState();
  const order = state.cardOrder[listId as ListId];
  return order && state.listOrder.includes(listId as ListId) ? cardRoom(order) : 0;
}
