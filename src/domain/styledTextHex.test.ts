import { describe, expect, it } from "vitest";

import { copyCard } from "./duplicate";
import { readBoard, serializeBoard } from "./persistence";
import { applyStyle, readSegs, styleOfRange } from "./styledText";
import type { BoardState, CardId, ListId } from "./types";

/** BD-11: selected words keep any hex colour, not only the board's 8. */
describe("a hex colour on selected words", () => {
  it("is applied and shown as the selection's colour", () => {
    const segs = applyStyle(["Lakers cover"], 0, 6, { kind: "color", color: "#1e90ff" as never });
    expect(segs).toEqual([["Lakers", { c: "#1e90ff" }], " cover"]);
    expect(styleOfRange(segs, 0, 6).c).toBe("#1e90ff");
  });

  it("is kept when read back, made #rrggbb; a bad colour is dropped as before", () => {
    expect(readSegs([["a", { c: "#ABC", b: 1 }], "b"])).toEqual([["a", { c: "#aabbcc", b: 1 }], "b"]);
    expect(readSegs([["a", { c: "#12345" }]])).toEqual(["a"]);
    expect(readSegs([["a", { c: "pink" }]])).toEqual(["a"]);
    expect(readSegs([["a", { c: "red" }]])).toEqual([["a", { c: "red" }]]);
  });

  const list = "l" as ListId;
  const card = "c" as CardId;
  const board: BoardState = {
    lists: { [list]: { id: list, title: "Dark picks", titleFmt: [["Dark", { c: "#111827" as never, h: 1 }], " picks"] } },
    cards: { [card]: { id: card, title: "Two words", titleFmt: [["Two", { c: "#ff6600" as never }], " words"] } },
    listOrder: [list],
    cardOrder: { [list]: [card] },
    trash: [],
    trashedLists: [],
  };

  it("survives a save and load", () => {
    const result = readBoard(JSON.parse(JSON.stringify(serializeBoard(board))));
    if (result.status === "unreadable" || !result.board) throw new Error("unreadable");
    expect(result.board.cards[card].titleFmt).toEqual([["Two", { c: "#ff6600" }], " words"]);
    expect(result.board.lists[list].titleFmt).toEqual([["Dark", { c: "#111827", h: 1 }], " picks"]);
  });

  it("survives a copy of the card", () => {
    expect(copyCard(board.cards[card]).titleFmt).toEqual([["Two", { c: "#ff6600" }], " words"]);
  });
});
