/**
 * Styled title segments (domain/styledText.ts) in the page: drawn as text
 * nodes and spans in an editable box, read back from it, and the box's
 * selection as text offsets. DOM code, so it lives here and not in domain/.
 *
 * A styled span carries its style as data attributes (`data-c` for the
 * colour, `data-b` / `data-i` / `data-u` / `data-s` / `data-h` for the
 * switches) and the class from StyledText.module.css that draws them. The
 * same markup is used in the box and in the title shown when not editing, so
 * the two always look alike.
 */

import { isHexColor } from "../domain/colors";
import { cleanStyle, normalizeSegs, segText, STYLE_FLAGS, type Seg, type TextStyle } from "../domain/styledText";

import styles from "./StyledText.module.css";

export const STYLED_CLASS = styles.styled;

/** The data attributes that draw a style (spread onto a React span too). */
export function styleAttributes(style: TextStyle): Record<string, string> {
  const attributes: Record<string, string> = {};
  if (style.c) attributes["data-c"] = style.c;
  for (const flag of STYLE_FLAGS) if (style[flag]) attributes[`data-${flag}`] = "";
  return attributes;
}

/** A hex colour (BD-11) has no rule of its own in StyledText.module.css, so
    it rides on the span as `--styled-color`; a palette colour needs none. */
export function styleVars(style: TextStyle): Record<string, string> | undefined {
  return style.c && isHexColor(style.c) ? { "--styled-color": style.c } : undefined;
}

function styleFromElement(element: Element): TextStyle | undefined {
  const raw: Record<string, unknown> = { c: element.getAttribute("data-c") ?? undefined };
  for (const flag of STYLE_FLAGS) if (element.hasAttribute(`data-${flag}`)) raw[flag] = 1;
  return cleanStyle(raw);
}

/** Fills `root` with the segments: spans for styled text, <br> for line
    breaks, and one more <br> after a final break so its empty line shows
    (`readSegsFromDom` drops it). Text goes in as text nodes, never as HTML. */
export function renderSegs(root: HTMLElement, segs: readonly Seg[]): void {
  const doc = root.ownerDocument;
  root.textContent = "";
  for (const seg of segs) {
    const style = typeof seg === "string" ? undefined : seg[1];
    segText(seg)
      .split("\n")
      .forEach((line, index) => {
        if (index > 0) root.appendChild(doc.createElement("br"));
        if (!line) return;
        if (!style) {
          root.appendChild(doc.createTextNode(line));
          return;
        }
        const span = doc.createElement("span");
        span.className = STYLED_CLASS;
        for (const [name, value] of Object.entries(styleAttributes(style))) span.setAttribute(name, value);
        for (const [name, value] of Object.entries(styleVars(style) ?? {})) span.style.setProperty(name, value);
        span.textContent = line;
        root.appendChild(span);
      });
  }
  const last = segs[segs.length - 1];
  if (last !== undefined && segText(last).endsWith("\n")) root.appendChild(doc.createElement("br"));
}

/** Every node under `root`, in document order. */
function allNodes(root: Node): Node[] {
  const nodes: Node[] = [];
  const walk = (node: Node) => {
    for (const child of node.childNodes) {
      nodes.push(child);
      walk(child);
    }
  };
  walk(root);
  return nodes;
}

/** The last <br> when nothing comes after it: the placeholder that lets an
    empty last line show, which is no line break of its own. */
function trailingBr(nodes: readonly Node[]): Node | undefined {
  const last = [...nodes].reverse().find((node) => node.nodeName === "BR" || (node.nodeType === Node.TEXT_NODE && node.textContent));
  return last?.nodeName === "BR" ? last : undefined;
}

const BLOCKS = new Set(["DIV", "P", "LI"]);

/** The box's content as segments: each text node with the style of the
    styled span around it (none: plain), <br> and block starts as line
    breaks. Whatever markup the browser made while typing reads as plain. */
export function readSegsFromDom(root: HTMLElement): Seg[] {
  const nodes = allNodes(root);
  const placeholder = trailingBr(nodes);
  const segs: Seg[] = [];
  let text = "";
  for (const node of nodes) {
    if (node.nodeType === Node.TEXT_NODE) {
      const value = node.textContent ?? "";
      if (!value) continue;
      const owner = node.parentElement?.closest(`.${STYLED_CLASS}`);
      const style = owner && root.contains(owner) ? styleFromElement(owner) : undefined;
      segs.push(style ? [value, style] : value);
      text += value;
    } else if (node.nodeName === "BR") {
      if (node === placeholder) continue;
      segs.push("\n");
      text += "\n";
    } else if (BLOCKS.has(node.nodeName) && text && !text.endsWith("\n")) {
      segs.push("\n");
      text += "\n";
    }
  }
  return normalizeSegs(segs);
}

/** How many characters `node` holds, counting a <br> as one. */
function lengthOf(node: Node): number {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent?.length ?? 0;
  if (node.nodeName === "BR") return 1;
  let length = 0;
  for (const child of node.childNodes) length += lengthOf(child);
  return length;
}

/** A point in the box (as a selection gives it) as a text offset. */
function offsetOf(root: HTMLElement, container: Node, offset: number): number {
  const range = root.ownerDocument.createRange();
  range.setStart(root, 0);
  range.setEnd(container, offset);
  return lengthOf(range.cloneContents());
}

/** The box's selection as text offsets, or `null` when it is not in the box. */
export function selectionOffsets(root: HTMLElement): { start: number; end: number } | null {
  const selection = root.ownerDocument.getSelection();
  if (!selection || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) return null;
  return {
    start: offsetOf(root, range.startContainer, range.startOffset),
    end: offsetOf(root, range.endContainer, range.endOffset),
  };
}

/** A text offset as a point in the box. */
function pointAt(root: HTMLElement, offset: number): { node: Node; offset: number } {
  let at = 0;
  for (const node of allNodes(root)) {
    if (node.nodeType === Node.TEXT_NODE) {
      const length = node.textContent?.length ?? 0;
      if (offset <= at + length) return { node, offset: offset - at };
      at += length;
    } else if (node.nodeName === "BR") {
      const parent = node.parentNode!;
      const index = Array.prototype.indexOf.call(parent.childNodes, node);
      if (offset <= at) return { node: parent, offset: index };
      at += 1;
      if (offset === at) return { node: parent, offset: index + 1 };
    }
  }
  return { node: root, offset: root.childNodes.length };
}

/** Selects text offsets `start` to `end` in the box. */
export function selectOffsets(root: HTMLElement, start: number, end: number): void {
  const selection = root.ownerDocument.getSelection();
  if (!selection) return;
  const from = pointAt(root, start);
  const to = pointAt(root, end);
  const range = root.ownerDocument.createRange();
  range.setStart(from.node, from.offset);
  range.setEnd(to.node, to.offset);
  selection.removeAllRanges();
  selection.addRange(range);
}
