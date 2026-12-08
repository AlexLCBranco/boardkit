import { describe, expect, it } from "vitest";

import { newList } from "./newList";
import { createSeedBoard } from "./seed";
import type { ListId } from "./types";

describe("a new list", () => {
  it("starts with its card numbers hidden", () => {
    expect(newList("list-1" as ListId, "Ideas")).toEqual({ id: "list-1", title: "Ideas", numbersHidden: true });
  });

  it("is what a new board's starter lists are", () => {
    const board = createSeedBoard();
    expect(board.listOrder.length).toBeGreaterThan(0);
    for (const id of board.listOrder) {
      expect(board.lists[id].numbersHidden).toBe(true);
    }
  });
});
