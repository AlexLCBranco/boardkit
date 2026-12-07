import { copyCard } from "../../domain/duplicate";
import { cardRoom } from "../../domain/limits";
import { readBoard, serializeBoard } from "../../domain/persistence";
import { createBoard } from "../../domain/seed";
import type { BoardId, Card, CardId, ListId } from "../../domain/types";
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

/** The cards among `data` (cards kept by the whiteboard, or read from one
    of its files: not trusted) that Boardkit can read, each repaired as a
    saved board's cards are on load. */
export function readWhiteboardCards(data: readonly unknown[]): Card[] {
  const listId = "free" as ListId;
  const cards: Record<string, unknown> = {};
  const order: string[] = [];
  for (const item of data) {
    const id = item && typeof item === "object" ? (item as { id?: unknown }).id : null;
    if (typeof id !== "string" || !id || cards[id]) continue;
    cards[id] = item;
    order.push(id);
  }
  const empty = serializeBoard(createBoard([]), 0);
  const read = readBoard({ ...empty, board: { ...empty.board, lists: { [listId]: { id: listId, title: "" } }, cards, listOrder: [listId], cardOrder: { [listId]: order } } });
  if (read.status === "unreadable" || !read.board) return [];
  const board = read.board;
  return (board.cardOrder[listId] ?? []).map((id) => board.cards[id]).filter(Boolean);
}

/**
 * Takes cards off a board for good (not to its trash) and hands them over:
 * on the whiteboard a card dropped on the empty page leaves its list and
 * lives on the page until it is dropped on a list again (gauntlet GT-6
 * step 2). One undo step on the board. `null` when nothing was taken (none
 * of them is in a list, the board can't be opened).
 */
export function takeWhiteboardCards(take: { readonly boardId: string; readonly cardIds: readonly string[] }): readonly Card[] | null {
  if (!open(take.boardId as BoardId)) return null;
  const state = useBoardStore.getState();
  const inLists = new Set(state.listOrder.flatMap((id) => state.cardOrder[id] ?? []));
  const cardIds = take.cardIds as readonly CardId[];
  const cards = cardIds.filter((id, i) => inLists.has(id) && cardIds.indexOf(id) === i).map((id) => state.cards[id]);
  if (cards.length === 0) return null;
  const before = state.history;
  state.removeCards(cards.map((card) => card.id));
  if (useBoardStore.getState().history === before) return null;
  flushPersist();
  return cards;
}

/**
 * Puts cards the whiteboard holds (`takeWhiteboardCards`) into a list, at a
 * place. One undo step on the board. Returns the ids they have there (a
 * card keeps its id unless the board has one with it), or `null` when
 * nothing was put: the list is full or gone, no card could be read, the
 * board can't be opened.
 */
export function putWhiteboardCards(put: { readonly boardId: string; readonly listId: string; readonly index: number; readonly cards: readonly unknown[] }): readonly string[] | null {
  const cards = readWhiteboardCards(put.cards);
  if (cards.length === 0 || !open(put.boardId as BoardId)) return null;
  const ids = useBoardStore.getState().insertCards(put.listId as ListId, put.index, cards);
  if (!ids) return null;
  flushPersist();
  return ids;
}

/** The cards among `cardIds` that are in a list of the open board, each once,
    in the order given. */
function inLists(cardIds: readonly string[]): Card[] {
  const state = useBoardStore.getState();
  const listed = new Set(state.listOrder.flatMap((id) => state.cardOrder[id] ?? []));
  const ids = cardIds as readonly CardId[];
  return ids.filter((id, i) => listed.has(id) && ids.indexOf(id) === i).map((id) => state.cards[id]);
}

/**
 * Copies of cards of a board, each a new card of its own (a new id, the
 * same title, colour, thots...), for the whiteboard to put somewhere
 * (`putWhiteboardCards`) or keep on its page (gauntlet GT-6 step 3). The
 * board is not changed. In the order given; `null` when none of them is in
 * a list or the board can't be opened.
 */
export function copyWhiteboardCards(copy: { readonly boardId: string; readonly cardIds: readonly string[] }): readonly Card[] | null {
  if (!open(copy.boardId as BoardId)) return null;
  const cards = inLists(copy.cardIds);
  return cards.length === 0 ? null : cards.map(copyCard);
}

/**
 * Deletes cards on the whiteboard: they go to their board's trash, as a
 * card deleted in Boardkit does (gauntlet GT-6 step 3). One undo step on the
 * board. Returns the ids deleted, or `null` when nothing was (none of them
 * is in a list, the board can't be opened).
 */
export function deleteWhiteboardCards(del: { readonly boardId: string; readonly cardIds: readonly string[] }): readonly string[] | null {
  if (!open(del.boardId as BoardId)) return null;
  const ids = inLists(del.cardIds).map((card) => card.id);
  if (ids.length === 0) return null;
  const before = useBoardStore.getState().history;
  useBoardStore.getState().trashCards(ids);
  if (useBoardStore.getState().history === before) return null;
  flushPersist();
  return ids;
}
