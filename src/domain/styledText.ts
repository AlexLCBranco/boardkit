/**
 * Styled words in a title (BD-10): a few words of a card's or a list's title
 * in one of the board's colours, bold, italic, underlined, struck through or
 * highlighted.
 *
 * The title itself stays plain text in `title`, so everything that reads a
 * title -- search, sorting, history labels, LinkKit -- reads the same words
 * as before. The styled version sits beside it in `titleFmt`: the title cut
 * into segments, each plain or with a style. A `titleFmt` counts only while
 * its segments put together are exactly the title, so a writer that knows
 * nothing of it (an older build, LinkKit) and changes the title makes the
 * title plain again instead of styling the wrong words.
 *
 * The segment format is CalendarKit's styled notes' (CK-56), so the gauntlet
 * whiteboard sees one shape for styled text whichever kit drew it. A colour
 * is one of the board's 8 by name or any `#rrggbb` hex (BD-11), the same
 * kinds card and list colours use.
 *
 * Pure: no React, no DOM. Offsets are in UTF-16 code units, as a string's.
 */

import { knownColor } from "./colors";
import type { ItemColor } from "./types";

/** The switches a style can turn on, besides a colour: bold, italic,
    underline, strikethrough, highlight. */
export const STYLE_FLAGS = ["b", "i", "u", "s", "h"] as const;
export type StyleFlag = (typeof STYLE_FLAGS)[number];

/** A segment's style: only what is on is written. */
export interface TextStyle {
  readonly c?: ItemColor;
  readonly b?: 1;
  readonly i?: 1;
  readonly u?: 1;
  readonly s?: 1;
  readonly h?: 1;
}

/** A plain segment is its text; a styled one is `[text, style]`. */
export type Seg = string | readonly [string, TextStyle];

/** A title's styled version: its segments. Absent on a plain title. */
export type TextFmt = readonly Seg[];

/** One change made from the style bar: a colour (null takes it off), or a
    switch turned on or off. */
export type StyleChange =
  | { readonly kind: "color"; readonly color: ItemColor | null }
  | { readonly kind: "flag"; readonly flag: StyleFlag; readonly on: boolean };

export const segText = (seg: Seg): string => (typeof seg === "string" ? seg : seg[0]);
const segStyle = (seg: Seg): TextStyle | undefined => (typeof seg === "string" ? undefined : seg[1]);
const textOf = (segs: readonly Seg[]): string => segs.map(segText).join("");

/** A short key per style, so two styles can be compared as strings. */
const styleKey = (style: TextStyle | undefined): string =>
  style ? `${style.c ?? ""}${STYLE_FLAGS.filter((flag) => style[flag]).join("")}` : "";

/** A style, checked: a known colour (one of the 8, or a hex made
    `#rrggbb`) and switches set to 1; anything else is dropped. `undefined` when nothing is on. */
export function cleanStyle(value: unknown): TextStyle | undefined {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as Record<string, unknown>;
  const style: { c?: ItemColor } & Partial<Record<StyleFlag, 1>> = {};
  const color = knownColor(raw.c);
  if (color) style.c = color;
  for (const flag of STYLE_FLAGS) if (raw[flag]) style[flag] = 1;
  return styleKey(style) ? style : undefined;
}

/** Segments made tidy: empty ones dropped, neighbours with the same style
    joined, plain ones as strings. */
export function normalizeSegs(segs: readonly Seg[]): Seg[] {
  const out: Seg[] = [];
  for (const seg of segs) {
    const text = segText(seg);
    if (!text) continue;
    const style = cleanStyle(segStyle(seg));
    const last = out[out.length - 1];
    if (last !== undefined && styleKey(segStyle(last)) === styleKey(style)) {
      out[out.length - 1] = typeof last === "string" ? last + text : [last[0] + text, last[1]];
    } else {
      out.push(style ? [text, style] : text);
    }
  }
  return out;
}

export const hasStyle = (segs: readonly Seg[] | undefined): boolean =>
  !!segs?.some((seg) => typeof seg !== "string");

/** Saved segments, checked: strings and `[string, style]` pairs, tidied.
    Anything else is `undefined` (the title then shows plain). */
export function readSegs(value: unknown): Seg[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const segs: Seg[] = [];
  for (const seg of value) {
    if (typeof seg === "string") segs.push(seg);
    else if (Array.isArray(seg) && typeof seg[0] === "string") segs.push([seg[0], cleanStyle(seg[1]) ?? {}]);
    else return undefined;
  }
  return normalizeSegs(segs);
}

/** Whether a saved `titleFmt` is well formed (repair keeps it if so). */
export const isTextFmt = (value: unknown): boolean => readSegs(value) !== undefined;

/** The segments to show for a title: its `fmt` when that is exactly its
    text, else the text plain. */
export function segsFor(text: string, fmt: TextFmt | undefined): Seg[] {
  if (fmt && textOf(fmt) === text) return normalizeSegs(fmt);
  return text ? [text] : [];
}

/** What a title stores from typed segments: its text, and its `fmt` only
    when something is styled. */
export function fromSegs(segs: readonly Seg[]): { readonly text: string; readonly fmt?: Seg[] } {
  const tidy = normalizeSegs(segs);
  const text = textOf(tidy);
  return hasStyle(tidy) ? { text, fmt: tidy } : { text };
}

/** Whether two segment lists show the same thing. */
export function sameSegs(a: readonly Seg[], b: readonly Seg[]): boolean {
  const x = normalizeSegs(a);
  const y = normalizeSegs(b);
  return x.length === y.length && x.every((seg, k) => segText(seg) === segText(y[k]) && styleKey(segStyle(seg)) === styleKey(segStyle(y[k])));
}

/** The part of `segs` between two text offsets, styles kept. */
export function sliceSegs(segs: readonly Seg[], start: number, end: number): Seg[] {
  const out: Seg[] = [];
  let at = 0;
  for (const seg of segs) {
    const text = segText(seg);
    const from = Math.max(start, at);
    const to = Math.min(end, at + text.length);
    if (from < to) {
      const part = text.slice(from - at, to - at);
      const style = segStyle(seg);
      out.push(style ? [part, style] : part);
    }
    at += text.length;
  }
  return normalizeSegs(out);
}

/** Segments with the whitespace at both ends taken off, as a committed
    title's text is trimmed. */
export function trimSegs(segs: readonly Seg[]): Seg[] {
  const text = textOf(segs);
  const start = text.length - text.trimStart().length;
  const end = text.trimEnd().length;
  return start < end ? sliceSegs(segs, start, end) : [];
}

function changed(style: TextStyle | undefined, change: StyleChange): TextStyle | undefined {
  const next: { c?: ItemColor } & Partial<Record<StyleFlag, 1>> = { ...style };
  if (change.kind === "color") {
    if (change.color) next.c = change.color;
    else delete next.c;
  } else if (change.on) {
    next[change.flag] = 1;
  } else {
    delete next[change.flag];
  }
  return cleanStyle(next);
}

/** `segs` with one change made to the text between `start` and `end` only. */
export function applyStyle(segs: readonly Seg[], start: number, end: number, change: StyleChange): Seg[] {
  if (start >= end) return normalizeSegs(segs);
  const length = textOf(segs).length;
  const middle = sliceSegs(segs, start, end).map((seg): Seg => {
    const style = changed(segStyle(seg), change);
    return style ? [segText(seg), style] : segText(seg);
  });
  return normalizeSegs([...sliceSegs(segs, 0, start), ...middle, ...sliceSegs(segs, end, length)]);
}

/** What the style bar shows as on for a selection: a switch is on when every
    selected letter has it, the colour when every one has the same. */
export function styleOfRange(segs: readonly Seg[], start: number, end: number): TextStyle {
  const parts = sliceSegs(segs, start, end).filter((seg) => segText(seg).trim());
  if (parts.length === 0) return {};
  const styles = parts.map(segStyle);
  const result: { c?: ItemColor } & Partial<Record<StyleFlag, 1>> = {};
  const color = styles[0]?.c;
  if (color && styles.every((style) => style?.c === color)) result.c = color;
  for (const flag of STYLE_FLAGS) if (styles.every((style) => style?.[flag])) result[flag] = 1;
  return result;
}

/**
 * A title's segments with `text[start, end)` cut out, in step with
 * `cutText` (domain/thots.ts): the gap closed up with one plain space and
 * the ends trimmed, so the rest keeps its styles.
 */
export function cutSegs(segs: readonly Seg[], start: number, end: number): Seg[] {
  const text = textOf(segs);
  const beforeEnd = text.slice(0, start).replace(/[ \t]+$/, "").length;
  const afterStart = text.length - text.slice(end).replace(/^[ \t]+/, "").length;
  const before = text.slice(0, beforeEnd);
  const after = text.slice(afterStart);
  const joiner = before && after && !/\n$/.test(before) && !/^\n/.test(after) ? " " : "";
  return trimSegs([...sliceSegs(segs, 0, beforeEnd), joiner, ...sliceSegs(segs, afterStart, text.length)]);
}

/** A card or list with a new title, its styled version beside it when there
    is one that fits, and no stale `titleFmt` left behind when there isn't. */
export function withTitle<T extends { readonly title: string; readonly titleFmt?: TextFmt }>(
  item: T,
  title: string,
  fmt?: TextFmt,
): T {
  const { titleFmt: _old, ...rest } = item;
  const fits = fmt !== undefined && hasStyle(fmt) && textOf(fmt) === title;
  return (fits ? { ...rest, title, titleFmt: normalizeSegs(fmt) } : { ...rest, title }) as unknown as T;
}
