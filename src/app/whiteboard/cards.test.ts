import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MAX_CARDS_PER_LIST } from "../../domain/limits";
import { readBoard, serializeBoard, serializeRegistry } from "../../domain/persistence";
import { createBoard } from "../../domain/seed";
import type { BoardId, BoardState } from "../../domain/types";

/**
 * Card moves made by the gauntlet whiteboard (`moveWhiteboardCards`): the
 * real board store in embed mode, against an in-memory `localStorage`.
 */

const A = "boardA" as BoardId;
const B = "boardB" as BoardId;

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    key: (i: number) => [...data.keys()][i] ?? null,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, String(value)),
    removeItem: (key: string) => void data.delete(key),
    clear: () => data.clear(),
  };
}

function store(boardId: BoardId, board: BoardState) {
  localStorage.setItem(`boardkit:board:${boardId}`, JSON.stringify(serializeBoard(board, 1)));
}

function twoBoards(a = createBoard([{ title: "To do", cards: ["Rent", "Bins", "Milk"] }, { title: "Done", cards: ["Post"] }]), b = createBoard([{ title: "Doing", cards: ["Plan"] }])) {
  store(A, a);
  store(B, b);
  localStorage.setItem("boardkit:registry", JSON.stringify(serializeRegistry([{ id: A, name: "Week 36" }, { id: B, name: "Sprint" }], B)));
  return { a, b };
}

/** A stored board's lists, as the card titles in each, in order. */
function titles(boardId: BoardId): string[][] {
  const read = readBoard(JSON.parse(localStorage.getItem(`boardkit:board:${boardId}`)!));
  if (read.status !== "ok") throw new Error("board unreadable");
  const board = read.board;
  return board.listOrder.map((listId) => board.cardOrder[listId].map((id) => board.cards[id].title));
}

/** The whiteboard's Boardkit, as it loads it: embed mode, no board open. */
async function whiteboard() {
  vi.resetModules();
  const embed = await import("../../store/embedStore");
  embed.setEmbeddedForTests({ id: "whiteboard:none" });
  await import("../../store/boardStore");
  const cards = await import("./cards");
  const history = await import("./history");
  const steps: string[] = [];
  history.onBoardHistory(({ boardId, kind }) => steps.push(`${kind}:${boardId}`));
  return { ...cards, ...history, steps };
}

beforeEach(() => {
  vi.stubGlobal("localStorage", memoryStorage());
  vi.stubGlobal("window", new EventTarget());
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("moveWhiteboardCards, within a board", () => {
  it("moves several cards to a place in another list, stored at once, as one undo step", async () => {
    const { a } = twoBoards();
    const [todo, done] = a.listOrder;
    const [rent, , milk] = a.cardOrder[todo];
    const wb = await whiteboard();
    expect(wb.moveWhiteboardCards({ fromBoardId: A, cardIds: [milk, rent], toBoardId: A, toListId: done, index: 0 })).not.toBeNull();
    expect(titles(A)).toEqual([["Bins"], ["Milk", "Rent", "Post"]]);
    expect(wb.steps).toEqual([`step:${A}`]);
    expect(wb.undoBoard(A)).toBe(true);
    expect(titles(A)).toEqual([["Rent", "Bins", "Milk"], ["Post"]]);
    expect(wb.redoBoard(A)).toBe(true);
    expect(titles(A)).toEqual([["Bins"], ["Milk", "Rent", "Post"]]);
  });

  it("reorders inside a list: the place counts the list without the moved card", async () => {
    const { a } = twoBoards();
    const [todo] = a.listOrder;
    const [rent] = a.cardOrder[todo];
    const wb = await whiteboard();
    expect(wb.moveWhiteboardCards({ fromBoardId: A, cardIds: [rent], toBoardId: A, toListId: todo, index: 2 })).not.toBeNull();
    expect(titles(A)[0]).toEqual(["Bins", "Milk", "Rent"]);
  });

  it("changes nothing, and makes no undo step, when the card is already there", async () => {
    const { a } = twoBoards();
    const [todo] = a.listOrder;
    const [rent] = a.cardOrder[todo];
    const wb = await whiteboard();
    expect(wb.moveWhiteboardCards({ fromBoardId: A, cardIds: [rent], toBoardId: A, toListId: todo, index: 0 })).toBeNull();
    expect(wb.steps).toEqual([]);
    expect(wb.undoBoard(A)).toBe(false);
  });

  it("refuses a list with no room", async () => {
    const full = createBoard([{ title: "One", cards: ["Rent"] }, { title: "Full", cards: Array.from({ length: MAX_CARDS_PER_LIST }, (_, i) => `c${i}`) }]);
    twoBoards(full);
    const [one, fullList] = full.listOrder;
    const wb = await whiteboard();
    expect(wb.whiteboardListRoom(A, fullList)).toBe(0);
    expect(wb.whiteboardListRoom(A, one)).toBe(MAX_CARDS_PER_LIST - 1);
    expect(wb.moveWhiteboardCards({ fromBoardId: A, cardIds: full.cardOrder[one], toBoardId: A, toListId: fullList, index: 0 })).toBeNull();
    expect(titles(A)[0]).toEqual(["Rent"]);
  });
});

describe("moveWhiteboardCards, to another board", () => {
  it("takes the cards off one board and puts them on the other, one undo step on each", async () => {
    const { a, b } = twoBoards();
    const [todo] = a.listOrder;
    const [rent, bins] = a.cardOrder[todo];
    const [doing] = b.listOrder;
    const wb = await whiteboard();
    expect(wb.moveWhiteboardCards({ fromBoardId: A, cardIds: [rent, bins], toBoardId: B, toListId: doing, index: 1 })).not.toBeNull();
    expect(titles(A)).toEqual([["Milk"], ["Post"]]);
    expect(titles(B)).toEqual([["Plan", "Rent", "Bins"]]);
    // Not in the trash of the board they left: they moved.
    const left = readBoard(JSON.parse(localStorage.getItem(`boardkit:board:${A}`)!));
    expect(left.status === "ok" && left.board.trash).toEqual([]);
    expect(left.status === "ok" && Object.keys(left.board.cards).length).toBe(2);
    expect(wb.steps).toEqual([`step:${B}`, `step:${A}`]);

    // Undone the other way round, everything is back.
    expect(wb.undoBoard(A)).toBe(true);
    expect(wb.undoBoard(B)).toBe(true);
    expect(titles(A)).toEqual([["Rent", "Bins", "Milk"], ["Post"]]);
    expect(titles(B)).toEqual([["Plan"]]);
    expect(wb.redoBoard(B)).toBe(true);
    expect(wb.redoBoard(A)).toBe(true);
    expect(titles(A)).toEqual([["Milk"], ["Post"]]);
    expect(titles(B)).toEqual([["Plan", "Rent", "Bins"]]);
    // Opening a board again with its history kept is not a new step.
    expect(wb.steps).toEqual([`step:${B}`, `step:${A}`]);
  });

  it("leaves both boards alone when the other board's list has no room", async () => {
    const full = createBoard([{ title: "Full", cards: Array.from({ length: MAX_CARDS_PER_LIST }, (_, i) => `c${i}`) }]);
    const { a } = twoBoards(undefined, full);
    const [todo] = a.listOrder;
    const wb = await whiteboard();
    expect(wb.moveWhiteboardCards({ fromBoardId: A, cardIds: [a.cardOrder[todo][0]], toBoardId: B, toListId: full.listOrder[0], index: 0 })).toBeNull();
    expect(titles(A)[0]).toEqual(["Rent", "Bins", "Milk"]);
    expect(titles(B)[0]).toHaveLength(MAX_CARDS_PER_LIST);
    expect(wb.steps).toEqual([]);
  });
});

describe("takeWhiteboardCards and putWhiteboardCards (a card out of every list, and back)", () => {
  it("takes cards off the board, not to its trash, as one undo step", async () => {
    const { a } = twoBoards();
    const [todo] = a.listOrder;
    const [rent, , milk] = a.cardOrder[todo];
    const wb = await whiteboard();
    const taken = wb.takeWhiteboardCards({ boardId: A, cardIds: [milk, rent] });
    expect(taken?.map((card) => card.title)).toEqual(["Milk", "Rent"]);
    expect(titles(A)).toEqual([["Bins"], ["Post"]]);
    const left = readBoard(JSON.parse(localStorage.getItem(`boardkit:board:${A}`)!));
    expect(left.status === "ok" && left.board.trash).toEqual([]);
    expect(left.status === "ok" && Object.keys(left.board.cards).length).toBe(2);
    expect(wb.steps).toEqual([`step:${A}`]);
    expect(wb.undoBoard(A)).toBe(true);
    expect(titles(A)).toEqual([["Rent", "Bins", "Milk"], ["Post"]]);
    expect(wb.redoBoard(A)).toBe(true);
    expect(titles(A)).toEqual([["Bins"], ["Post"]]);
  });

  it("takes nothing when no card is in a list", async () => {
    twoBoards();
    const wb = await whiteboard();
    expect(wb.takeWhiteboardCards({ boardId: A, cardIds: ["nope"] })).toBeNull();
    expect(wb.takeWhiteboardCards({ boardId: "gone", cardIds: ["nope"] })).toBeNull();
    expect(wb.steps).toEqual([]);
  });

  it("puts a taken card into a list of another board at a place, with everything it had, as one undo step", async () => {
    const coloured = createBoard([{ title: "To do", cards: ["Rent"] }]);
    const rent = coloured.cardOrder[coloured.listOrder[0]][0];
    const { b } = twoBoards({ ...coloured, cards: { [rent]: { ...coloured.cards[rent], color: "red", description: "by Friday", check: "green" } } });
    const [doing] = b.listOrder;
    const wb = await whiteboard();
    // Kept by the whiteboard as plain data in between.
    const kept = JSON.parse(JSON.stringify(wb.takeWhiteboardCards({ boardId: A, cardIds: [rent] })));
    wb.steps.length = 0;
    expect(wb.putWhiteboardCards({ boardId: B, listId: doing, index: 0, cards: kept })).toEqual([rent]);
    expect(titles(B)).toEqual([["Rent", "Plan"]]);
    const read = readBoard(JSON.parse(localStorage.getItem(`boardkit:board:${B}`)!));
    expect(read.status === "ok" && read.board.cards[rent]).toEqual({ id: rent, title: "Rent", color: "red", description: "by Friday", check: "green" });
    expect(wb.steps).toEqual([`step:${B}`]);
    expect(wb.undoBoard(B)).toBe(true);
    expect(titles(B)).toEqual([["Plan"]]);
  });

  it("gives a put card a new id when the board has one with that id", async () => {
    const { a } = twoBoards();
    const [todo] = a.listOrder;
    const [rent] = a.cardOrder[todo];
    const wb = await whiteboard();
    const ids = wb.putWhiteboardCards({ boardId: A, listId: todo, index: 3, cards: [{ id: rent, title: "Rent again" }] });
    expect(ids).toHaveLength(1);
    expect(ids![0]).not.toBe(rent);
    expect(titles(A)[0]).toEqual(["Rent", "Bins", "Milk", "Rent again"]);
  });

  it("puts nothing into a full or missing list, and nothing that is not a card", async () => {
    const full = createBoard([{ title: "Full", cards: Array.from({ length: MAX_CARDS_PER_LIST }, (_, i) => `c${i}`) }]);
    twoBoards(full);
    const wb = await whiteboard();
    expect(wb.putWhiteboardCards({ boardId: A, listId: full.listOrder[0], index: 0, cards: [{ id: "x", title: "One more" }] })).toBeNull();
    expect(wb.putWhiteboardCards({ boardId: A, listId: "nope", index: 0, cards: [{ id: "x", title: "One more" }] })).toBeNull();
    expect(wb.putWhiteboardCards({ boardId: B, listId: "nope", index: 0, cards: [null, 7, "card", { title: "no id" }] })).toBeNull();
    expect(wb.steps).toEqual([]);
  });

  it("reads kept cards as a saved board's: a colour or kind this build can't read is dropped, the card stays", async () => {
    twoBoards();
    const wb = await whiteboard();
    expect(wb.readWhiteboardCards([{ id: "x", title: "Rent", color: "not-a-colour", kind: "from-the-future" }, { id: "x", title: "twice" }, null])).toEqual([{ id: "x", title: "Rent" }]);
  });
});

describe("copyWhiteboardCards and deleteWhiteboardCards (gauntlet GT-6 step 3)", () => {
  it("hands over copies with new ids and everything the cards had, and leaves the board alone", async () => {
    const coloured = createBoard([{ title: "To do", cards: ["Rent", "Bins"] }]);
    const [rent, bins] = coloured.cardOrder[coloured.listOrder[0]];
    twoBoards({ ...coloured, cards: { ...coloured.cards, [rent]: { ...coloured.cards[rent], color: "red", description: "by Friday" } } });
    const wb = await whiteboard();
    const copies = wb.copyWhiteboardCards({ boardId: A, cardIds: [bins, rent, rent, "nope"] });
    expect(copies?.map((card) => card.title)).toEqual(["Bins", "Rent"]);
    expect(copies![1]).toEqual({ id: copies![1].id, title: "Rent", color: "red", description: "by Friday" });
    expect([rent, bins]).not.toContain(copies![0].id);
    expect([rent, bins]).not.toContain(copies![1].id);
    expect(titles(A)).toEqual([["Rent", "Bins"]]);
    expect(wb.steps).toEqual([]);
    // Put right under the original: a card of its own.
    expect(wb.putWhiteboardCards({ boardId: A, listId: coloured.listOrder[0], index: 1, cards: [copies![1]] })).toEqual([copies![1].id]);
    expect(titles(A)).toEqual([["Rent", "Rent", "Bins"]]);
  });

  it("copies nothing when no card is in a list", async () => {
    twoBoards();
    const wb = await whiteboard();
    expect(wb.copyWhiteboardCards({ boardId: A, cardIds: ["nope"] })).toBeNull();
    expect(wb.copyWhiteboardCards({ boardId: "gone", cardIds: ["nope"] })).toBeNull();
  });

  it("deletes several cards to the board's trash as one undo step", async () => {
    const { a } = twoBoards();
    const [todo, done] = a.listOrder;
    const [rent, , milk] = a.cardOrder[todo];
    const [post] = a.cardOrder[done];
    const wb = await whiteboard();
    expect(wb.deleteWhiteboardCards({ boardId: A, cardIds: [post, rent, milk, "nope"] })).toEqual([post, rent, milk]);
    expect(titles(A)).toEqual([["Bins"], []]);
    const left = readBoard(JSON.parse(localStorage.getItem(`boardkit:board:${A}`)!));
    expect(left.status === "ok" && left.board.trash.map((entry) => entry.cardId).sort()).toEqual([rent, milk, post].sort());
    expect(left.status === "ok" && Object.keys(left.board.cards).length).toBe(4);
    expect(wb.steps).toEqual([`step:${A}`]);
    expect(wb.undoBoard(A)).toBe(true);
    expect(titles(A)).toEqual([["Rent", "Bins", "Milk"], ["Post"]]);
    expect(wb.undoBoard(A)).toBe(false);
    expect(wb.redoBoard(A)).toBe(true);
    expect(titles(A)).toEqual([["Bins"], []]);
  });

  it("deletes nothing, and makes no undo step, when no card is in a list", async () => {
    twoBoards();
    const wb = await whiteboard();
    expect(wb.deleteWhiteboardCards({ boardId: A, cardIds: ["nope"] })).toBeNull();
    expect(wb.deleteWhiteboardCards({ boardId: "gone", cardIds: ["nope"] })).toBeNull();
    expect(wb.steps).toEqual([]);
  });
});
