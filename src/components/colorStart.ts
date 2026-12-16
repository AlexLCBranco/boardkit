import { isHexColor } from "../domain/colors";
import type { HexColor, ItemColor } from "../domain/types";

/**
 * What the custom picker opens on: the colour already on the item, else a
 * neutral starting point. A palette colour is resolved through the CSS
 * custom property that defines it, so the palette stays defined in one place
 * (tokens.css) rather than being copied into a table here.
 */
export function startingColor(value: ItemColor | undefined): HexColor {
  if (value !== undefined && isHexColor(value)) {
    return value;
  }
  const source = value === undefined ? "--accent" : `--palette-${value}`;
  const resolved = getComputedStyle(document.documentElement).getPropertyValue(source).trim();
  return (/^#[0-9a-f]{6}$/i.test(resolved) ? resolved.toLowerCase() : "#748ffc") as HexColor;
}
