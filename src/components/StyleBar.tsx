import { useLayoutEffect, type RefObject } from "react";
import { createPortal } from "react-dom";

import { accentCss } from "../domain/colors";
import type { StyleChange, StyleFlag, TextStyle } from "../domain/styledText";
import { PALETTE_COLORS } from "../domain/types";

import styles from "./StyleBar.module.css";

interface StyleBarProps {
  /** The selection's box, in viewport pixels. */
  readonly at: { readonly left: number; readonly top: number; readonly bottom: number };
  /** What the selected words already have (shown pressed). */
  readonly active: TextStyle;
  readonly onChange: (change: StyleChange) => void;
  /** Set to the bar's element, so a press on it is not a click away. */
  readonly barRef: RefObject<HTMLDivElement | null>;
}

/** Gap between the selection and the bar, and kept from the window's edges.
    Layout geometry, not a token (as SelectionMenu's). */
const GAP = 6;
const EDGE_MARGIN = 8;

const FLAGS: readonly { flag: StyleFlag; label: string; text: string }[] = [
  { flag: "b", label: "Bold", text: "B" },
  { flag: "i", label: "Italic (slanted)", text: "I" },
  { flag: "u", label: "Underline", text: "U" },
  { flag: "s", label: "Strike through", text: "S" },
  { flag: "h", label: "Highlight", text: "H" },
];

const nameOf = (color: string) => color[0].toUpperCase() + color.slice(1);

/**
 * The small bar over selected words in a title being edited (BD-10): the
 * board's colours, then bold, italic, underline, strike through and
 * highlight. It changes only the selected words. A colour or switch that is
 * on shows pressed, and pressing it again takes it off.
 *
 * Portalled to the page, like SelectionMenu: a card carries a transform and
 * sits in scroll boxes. Presses on it never take the focus (the selection
 * stays) and stop at its edge, so they never reach the card's drag listeners
 * through the React tree.
 */
export function StyleBar({ at, active, onChange, barRef }: StyleBarProps) {
  useLayoutEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    const left = Math.max(EDGE_MARGIN, Math.min(at.left, window.innerWidth - bar.offsetWidth - EDGE_MARGIN));
    const above = at.top - bar.offsetHeight - GAP;
    const top = above >= EDGE_MARGIN ? above : Math.min(at.bottom + GAP, window.innerHeight - bar.offsetHeight - EDGE_MARGIN);
    bar.style.left = `${left}px`;
    bar.style.top = `${top}px`;
    bar.style.visibility = "visible";
  });

  const stop = (event: React.SyntheticEvent) => event.stopPropagation();
  const keep = (event: React.SyntheticEvent) => {
    event.preventDefault();
    event.stopPropagation();
  };

  return createPortal(
    <div
      ref={barRef}
      className={styles.bar}
      role="toolbar"
      aria-label="Style the selected words"
      data-style-bar=""
      data-capture-exclude="true"
      onPointerDown={keep}
      onMouseDown={keep}
      onClick={stop}
      onContextMenu={keep}
      onKeyDown={stop}
    >
      {PALETTE_COLORS.map((color) => {
        const on = active.c === color;
        const label = on ? `Take off ${color}` : `Make ${color}`;
        return (
          <button
            key={color}
            type="button"
            className={styles.swatch}
            style={{ background: accentCss(color) }}
            aria-label={label}
            aria-pressed={on}
            title={on ? label : nameOf(color)}
            data-style-color={color}
            onClick={() => onChange({ kind: "color", color: on ? null : color })}
          />
        );
      })}
      <span className={styles.separator} aria-hidden="true" />
      {FLAGS.map(({ flag, label, text }) => {
        const on = Boolean(active[flag]);
        return (
          <button
            key={flag}
            type="button"
            className={styles.button}
            data-flag={flag}
            data-style-flag={flag}
            aria-label={label}
            aria-pressed={on}
            title={on ? `${label}: on (press to take off)` : label}
            onClick={() => onChange({ kind: "flag", flag, on: !on })}
          >
            {text}
          </button>
        );
      })}
    </div>,
    document.body,
  );
}
