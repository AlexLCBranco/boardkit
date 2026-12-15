import { describe, expect, it } from "vitest";

import { readBoard, serializeBoard } from "./persistence";
import {
  applyStyle,
  cutSegs,
  fromSegs,
  readSegs,
  segsFor,
  styleOfRange,
  trimSegs,
  withTitle,
  type Seg,
} from "./styledText";
import { moveTitleTextToThots } from "./thots";
import type { BoardState, Card, CardId, ListId } from "./types";

describe("applyStyle", () => {
  it("styles only the selected words", () => {
    expect(applyStyle(["red sox win"], 0, 7, { kind: "color", color: "red" })).toEqual([
      ["red sox", { c: "red" }],
      " win",
    ]);
  });

  it("adds a switch on top of a colour, splitting where the selection ends", () => {
    const segs: Seg[] = [["red sox", { c: "red" }], " win"];
    expect(applyStyle(segs, 4, 11, { kind: "flag", flag: "b", on: true })).toEqual([
      ["red ", { c: "red" }],
      ["sox", { c: "red", b: 1 }],
      [" win", { b: 1 }],
    ]);
  });

  it("taking a style off joins the text back into plain", () => {
    const segs: Seg[] = ["a ", ["big", { u: 1 }], " b"];
    expect(applyStyle(segs, 2, 5, { kind: "flag", flag: "u", on: false })).toEqual(["a big b"]);
    expect(applyStyle([["x", { c: "blue" }]], 0, 1, { kind: "color", color: null })).toEqual(["x"]);
  });

  it("leaves everything alone for an empty selection", () => {
    expect(applyStyle(["abc"], 1, 1, { kind: "flag", flag: "i", on: true })).toEqual(["abc"]);
  });
});

describe("styleOfRange", () => {
  it("shows a switch or colour as on only when every selected letter has it", () => {
    const segs: Seg[] = [["ab", { c: "red", b: 1 }], ["cd", { b: 1 }]];
    expect(styleOfRange(segs, 0, 4)).toEqual({ b: 1 });
    expect(styleOfRange(segs, 0, 2)).toEqual({ c: "red", b: 1 });
  });
});

describe("segsFor / fromSegs", () => {
  it("shows a styled version only while it matches the title", () => {
    const fmt: Seg[] = [["Hi", { i: 1 }], " there"];
    expect(segsFor("Hi there", fmt)).toEqual(fmt);
    // Another writer (LinkKit, an older build) changed the title: plain.
    expect(segsFor("Hello there", fmt)).toEqual(["Hello there"]);
    expect(segsFor("", undefined)).toEqual([]);
  });

  it("stores no styled version for plain text", () => {
    expect(fromSegs(["a", "b"])).toEqual({ text: "ab" });
    expect(fromSegs([["a", { s: 1 }], "b"])).toEqual({ text: "ab", fmt: [["a", { s: 1 }], "b"] });
  });

  it("trims whitespace at the ends and keeps the styles inside", () => {
    expect(trimSegs(["  ", ["go", { h: 1 }], " now "])).toEqual([["go", { h: 1 }], " now"]);
  });
});

describe("readSegs", () => {
  it("drops unknown colours and switches, and refuses anything that isn't segments", () => {
    expect(readSegs([["a", { c: "pink", b: true, z: 1 }], "b"])).toEqual([["a", { b: 1 }], "b"]);
    expect(readSegs("abc")).toBeUndefined();
    expect(readSegs([1, 2])).toBeUndefined();
  });
});

describe("withTitle", () => {
  const card: Card = { id: "c" as CardId, title: "old", titleFmt: [["old", { b: 1 }]] };

  it("keeps a styled version that fits the new title", () => {
    expect(withTitle(card, "new", [["new", { c: "green" }]])).toEqual({
      id: "c",
      title: "new",
      titleFmt: [["new", { c: "green" }]],
    });
  });

  it("drops a stale one, so no wrong words are ever styled", () => {
    expect(withTitle(card, "new")).toEqual({ id: "c", title: "new" });
    expect(withTitle(card, "new", [["other", { b: 1 }]])).toEqual({ id: "c", title: "new" });
  });
});

describe("moving title words into thots", () => {
  it("keeps the styles of the words left in the title", () => {
    const card: Card = { id: "c" as CardId, title: "" };
    const segs: Seg[] = [["Lakers", { c: "purple" }], " cover the spread"];
    const moved = moveTitleTextToThots(card, "Lakers cover the spread", 7, 13, "pregame", segs);
    expect(moved.title).toBe("Lakers the spread");
    expect(moved.titleFmt).toEqual([["Lakers", { c: "purple" }], " the spread"]);
    expect(moved.description).toBe("cover");
  });

  it("cutSegs closes the gap like cutText", () => {
    expect(cutSegs([["a", { b: 1 }], " big b"], 2, 5)).toEqual([["a", { b: 1 }], " b"]);
  });
});

/** The board a saved copy loads as (failing the test when it can't be read). */
function loaded(raw: unknown): BoardState {
  const read = readBoard(raw);
  if (read.status === "unreadable" || !read.board) throw new Error("unreadable");
  return read.board;
}

describe("saving and loading", () => {
  const list = "l" as ListId;
  const [plain, styled] = ["p", "s"] as CardId[];
  const board: BoardState = {
    lists: { [list]: { id: list, title: "Picks", titleFmt: [["Picks", { u: 1 }]] } },
    cards: {
      [plain]: { id: plain, title: "Plain card" },
      [styled]: { id: styled, title: "Two words", titleFmt: [["Two", { c: "red" }], " words"] },
    },
    listOrder: [list],
    cardOrder: { [list]: [plain, styled] },
    trash: [],
    trashedLists: [],
  };

  it("keeps styled titles through a save and load, and plain ones plain", () => {
    const board2 = loaded(JSON.parse(JSON.stringify(serializeBoard(board))));
    expect(board2.cards[styled].titleFmt).toEqual([["Two", { c: "red" }], " words"]);
    expect(board2.lists[list].titleFmt).toEqual([["Picks", { u: 1 }]]);
    expect(board2.cards[plain]).toEqual({ id: plain, title: "Plain card" });
  });

  it("drops a damaged styled version and keeps the title", () => {
    const raw = JSON.parse(JSON.stringify(serializeBoard(board)));
    raw.board.cards[styled].titleFmt = "not segments";
    const board2 = loaded(raw);
    expect(board2.cards[styled]).toEqual({ id: styled, title: "Two words" });
  });
});
