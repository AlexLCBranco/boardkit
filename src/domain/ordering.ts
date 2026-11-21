/**
 * Pure ordering maths. No React, no store, no drag library -- just array
 * operations on ids, so the reorder logic is unit-testable on its own and
 * survives a future change of drag library untouched.
 */

import type { CardId, ListId } from "./types";

/**
 * Returns a new order with `activeId` moved to the position `overId`
 * currently occupies. Both must already be present in `order`; if either is
 * missing, or they are the same id, the input array is returned unchanged
 * (same reference, so callers and selectors can skip on no-op drags).
 */
export function moveWithinList(
  order: readonly CardId[],
  activeId: CardId,
  overId: CardId,
): readonly CardId[] {
  const fromIndex = order.indexOf(activeId);
  const toIndex = order.indexOf(overId);

  if (fromIndex === -1 || toIndex === -1 || fromIndex === toIndex) {
    return order;
  }

  const next = order.slice();
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

/**
 * Returns a new order with `id` inserted at `index` (clamped to the ends), for
 * a card that is born in the middle of a list rather than appended to it.
 */
export function insertAt(
  order: readonly CardId[],
  id: CardId,
  index: number,
): readonly CardId[] {
  const at = Math.min(Math.max(index, 0), order.length);
  return [...order.slice(0, at), id, ...order.slice(at)];
}

/**
 * Moves `activeId` out of `fromListId` and into `toListId`, landing just
 * before `overId` -- or at the end of the destination when `overId` is
 * `null`, which is how a drop on an empty list or open list space is
 * represented (there is no card there to land before).
 *
 * Only the two affected lists get new array references; every other list's
 * `cardOrder` entry keeps its identity, so a column unrelated to the drag
 * does not re-render.
 *
 * Callers are expected to only invoke this for a genuine cross-list move
 * (`fromListId !== toListId`) -- reordering within one list is
 * `moveWithinList`'s job.
 */
export function moveBetweenLists(
  cardOrder: Readonly<Record<ListId, readonly CardId[]>>,
  activeId: CardId,
  fromListId: ListId,
  toListId: ListId,
  overId: CardId | null,
): Readonly<Record<ListId, readonly CardId[]>> {
  const sourceOrder = cardOrder[fromListId].filter((id) => id !== activeId);

  // Filtered too: a drag-over that arrives before the card's own list has
  // re-rendered still names the list it left, and the card is already here.
  const destinationOrder = cardOrder[toListId].filter((id) => id !== activeId);
  const insertAt = overId === null ? destinationOrder.length : destinationOrder.indexOf(overId);
  destinationOrder.splice(insertAt === -1 ? destinationOrder.length : insertAt, 0, activeId);

  return {
    ...cardOrder,
    [fromListId]: sourceOrder,
    [toListId]: destinationOrder,
  };
}

/**
 * The list-order equivalent of `moveWithinList`. Kept as its own function
 * rather than a shared generic: the two operate on differently-branded id
 * arrays for conceptually different things (columns vs. cards inside one),
 * and the bodies are short enough that a generic would cost more to read
 * than it would save.
 */
export function moveList(
  order: readonly ListId[],
  activeId: ListId,
  overId: ListId,
): readonly ListId[] {
  const fromIndex = order.indexOf(activeId);
  const toIndex = order.indexOf(overId);

  if (fromIndex === -1 || toIndex === -1 || fromIndex === toIndex) {
    return order;
  }

  const next = order.slice();
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

/**
 * Puts `cardIds` (in that order) into `toListId` at `index`, taking them
 * out of whatever lists hold them. `index` counts the destination's cards
 * with the moved ones already gone: 0 is the top, past the end is the
 * bottom. For a move of several cards at once, from one list or many (the
 * gauntlet whiteboard, where cards are picked and dragged as objects).
 *
 * Returns the same object when nothing would change, and `null` when the
 * destination is not there. Lists not touched keep their arrays.
 */
export function placeCards(
  cardOrder: Readonly<Record<ListId, readonly CardId[]>>,
  cardIds: readonly CardId[],
  toListId: ListId,
  index: number,
): Readonly<Record<ListId, readonly CardId[]>> | null {
  if (!cardOrder[toListId]) return null;
  const moving = new Set(cardIds);
  const present = new Set<CardId>();
  const next: Record<ListId, readonly CardId[]> = {};
  for (const listId of Object.keys(cardOrder) as ListId[]) {
    const order = cardOrder[listId];
    const kept = order.filter((id) => {
      if (!moving.has(id)) return true;
      present.add(id);
      return false;
    });
    next[listId] = kept.length === order.length ? order : kept;
  }
  const placed = cardIds.filter((id, i) => present.has(id) && cardIds.indexOf(id) === i);
  if (placed.length === 0) return cardOrder;
  const rest = next[toListId];
  const at = Math.min(Math.max(index, 0), rest.length);
  const destination = [...rest.slice(0, at), ...placed, ...rest.slice(at)];
  const before = cardOrder[toListId];
  next[toListId] = destination.length === before.length && destination.every((id, i) => id === before[i]) ? before : destination;
  const same = (Object.keys(cardOrder) as ListId[]).every((listId) => next[listId] === cardOrder[listId]);
  return same ? cardOrder : next;
}
