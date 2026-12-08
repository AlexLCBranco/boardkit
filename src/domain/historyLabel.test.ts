import { describe, expect, it } from "vitest";

import { EMPTY_HISTORY, pushEntry, type BoardPatch } from "./history";
import { describeStep } from "./historyLabel";
import type { BoardState, Card, CardId, List, ListId } from "./types";

const L1 = "l1" as ListId;
const L2 = "l2" as ListId;
const C1 = "c1" as CardId;
const C2 = "c2" as CardId;

const card = (id: CardId, more: Partial<Card> = {}): Card => ({ id, title: "Rent", ...more });
const list = (id: ListId, more: Partial<List> = {}): List => ({ id, title: "To do", ...more });

const BOARD: BoardState = {
  lists: { [L1]: list(L1), [L2]: list(L2) },
  cards: { [C1]: card(C1), [C2]: card(C2) },
  listOrder: [L1, L2],
  cardOrder: { [L1]: [C1, C2], [L2]: [] },
  trash: [],
  trashedLists: [],
};

/** The name of the step that applies `patch` to the board. */
function nameOf(patch: BoardPatch, board: BoardState = BOARD): string {
  const entry = pushEntry(EMPTY_HISTORY, board, patch).past[0];
  return describeStep(entry);
}

describe("describeStep (BD-7: the undo button names the step)", () => {
  it("names adding, deleting and moving cards", () => {
    const C3 = "c3" as CardId;
    expect(nameOf({ cards: { ...BOARD.cards, [C3]: card(C3) }, cardOrder: { ...BOARD.cardOrder, [L2]: [C3] } })).toBe("add card");
    expect(
      nameOf({ cardOrder: { ...BOARD.cardOrder, [L1]: [C2] }, trash: [{ cardId: C1, listId: L1, deletedAt: 1 }] }),
    ).toBe("delete card");
    expect(
      nameOf({ cardOrder: { ...BOARD.cardOrder, [L1]: [] }, trash: [{ cardId: C1, listId: L1, deletedAt: 1 }] }),
    ).toBe("delete 2 cards");
    expect(nameOf({ cardOrder: { [L1]: [C2], [L2]: [C1] } })).toBe("move card");
    expect(nameOf({ cardOrder: { [L1]: [C2, C1], [L2]: [] } })).toBe("move card");
  });

  it("names bringing a card back from the trash", () => {
    const trashed: BoardState = {
      ...BOARD,
      cardOrder: { ...BOARD.cardOrder, [L1]: [C2] },
      trash: [{ cardId: C1, listId: L1, deletedAt: 1 }],
    };
    expect(nameOf({ cardOrder: BOARD.cardOrder, trash: [] }, trashed)).toBe("bring back card");
  });

  it("names changes to one card by what changed", () => {
    const change = (more: Partial<Card>) => nameOf({ cards: { ...BOARD.cards, [C1]: card(C1, more) } });
    expect(change({ title: "Rent for May" })).toBe("rename card");
    expect(change({ description: "ask first" })).toBe("change thots");
    expect(change({ title: "Rent", postgameDescription: "paid" })).toBe("change thots");
    expect(change({ title: "Re", description: "nt" })).toBe("move text to thots");
    expect(change({ color: "red" })).toBe("change card look");
    expect(change({ check: "green" })).toBe("change check mark");
    expect(change({ url: "https://example.com" })).toBe("change card link");
    expect(nameOf({ cards: { [C1]: card(C1, { color: "red" }), [C2]: card(C2, { color: "red" }) } })).toBe("change 2 cards");
  });

  it("names list steps", () => {
    const L3 = "l3" as ListId;
    expect(
      nameOf({ lists: { ...BOARD.lists, [L3]: list(L3) }, listOrder: [L1, L2, L3], cardOrder: { ...BOARD.cardOrder, [L3]: [] } }),
    ).toBe("add list");
    expect(nameOf({ listOrder: [L1], trashedLists: [{ listId: L2, deletedAt: 1 }] })).toBe("delete list");
    expect(nameOf({ listOrder: [L2, L1] })).toBe("move list");
    expect(nameOf({ lists: { ...BOARD.lists, [L1]: list(L1, { title: "Doing" }) } })).toBe("rename list");
    expect(nameOf({ lists: { ...BOARD.lists, [L1]: list(L1, { color: "blue" }) } })).toBe("change list look");
    expect(nameOf({ lists: { ...BOARD.lists, [L1]: list(L1, { width: 300 }) } })).toBe("resize list");
    expect(nameOf({ lists: { [L1]: list(L1, { width: 300 }), [L2]: list(L2, { width: 300 }) } })).toBe("resize lists");
    expect(nameOf({ lists: { ...BOARD.lists, [L1]: list(L1, { hasChecks: true }) } })).toBe("change list");
  });

  it("names board steps, and falls back to plain words", () => {
    expect(nameOf({ background: { kind: "color", color: "blue" } })).toBe("change background");
    expect(nameOf({ url: "https://example.com" })).toBe("change board link");
    expect(nameOf({ extras: { later: true } })).toBe("last change");
  });
});
