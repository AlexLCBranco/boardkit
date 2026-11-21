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
