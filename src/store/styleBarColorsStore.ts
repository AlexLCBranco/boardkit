import { create } from "zustand";

import { knownColor } from "../domain/colors";
import type { ItemColor } from "../domain/types";

/**
 * The colours the style bar over selected words offers first (BD-11).
 *
 * `null` (BoardKit itself): the board's 8 palette colours. An app the board
 * sits in (the gauntlet whiteboard, GT-52) can hand in its own list with
 * `setStyleBarColors` -- its colours, dark ones, the owner's own -- and the
 * bar shows those instead. Either way the bar also has the custom-colour
 * picker and this browser's recent colours after them.
 *
 * Per page, not per board, and never saved: it is the host's choice of
 * buttons, not part of any board.
 */
interface StyleBarColorsState {
  readonly colors: readonly ItemColor[] | null;
}

export const useStyleBarColorsStore = create<StyleBarColorsState>(() => ({ colors: null }));

/**
 * Sets the colours the style bar shows first. Each is a `#rgb` / `#rrggbb`
 * hex or one of the board's 8 colour names; anything else and repeats are
 * left out. `null` (or an empty list) goes back to the board's 8.
 */
export function setStyleBarColors(colors: readonly string[] | null): void {
  const known = (colors ?? [])
    .map(knownColor)
    .filter((color): color is ItemColor => color !== undefined)
    .filter((color, index, all) => all.indexOf(color) === index);
  useStyleBarColorsStore.setState({ colors: known.length > 0 ? known : null });
}
