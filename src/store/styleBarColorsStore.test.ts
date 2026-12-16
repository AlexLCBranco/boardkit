import { afterEach, describe, expect, it } from "vitest";

import { setStyleBarColors, useStyleBarColorsStore } from "./styleBarColorsStore";

/** BD-11: the app a board sits in chooses the style bar's first colours. */
describe("setStyleBarColors", () => {
  afterEach(() => setStyleBarColors(null));

  it("keeps good colours, made #rrggbb, once each; drops the rest", () => {
    setStyleBarColors(["#ABC", "red", "nope", "#aabbcc", "#111827"]);
    expect(useStyleBarColorsStore.getState().colors).toEqual(["#aabbcc", "red", "#111827"]);
  });

  it("goes back to the board's 8 for null or nothing usable", () => {
    setStyleBarColors(["#111827"]);
    setStyleBarColors(["nope"]);
    expect(useStyleBarColorsStore.getState().colors).toBeNull();
  });
});
