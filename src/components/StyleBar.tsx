import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";

import { accentCss, isHexColor } from "../domain/colors";
import type { StyleChange, StyleFlag, TextStyle } from "../domain/styledText";
import { PALETTE_COLORS, type HexColor, type ItemColor } from "../domain/types";
import { useRecentColors, useRememberColor } from "../store/selectors";
import { useStyleBarColorsStore } from "../store/styleBarColorsStore";
import { startingColor } from "./colorStart";
import { CustomColorPicker } from "./CustomColorPicker";

import styles from "./StyleBar.module.css";

interface StyleBarProps {
  /** The selection's box, in viewport pixels. */
  readonly at: { readonly left: number; readonly top: number; readonly bottom: number };
  /** What the selected words already have (shown pressed). */
  readonly active: TextStyle;
  readonly onChange: (change: StyleChange) => void;
  /** The custom-colour picker opened or closed. While it is open the focus
      may leave the title (into the picker), and the edit must stay open on
      the same words. */
  readonly onPickerOpenChange: (open: boolean) => void;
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

/** What a swatch is called: "Red" for one of the 8, the hex for any other. */
const nameOf = (color: ItemColor) => (isHexColor(color) ? color : color[0].toUpperCase() + color.slice(1));

/**
 * The small bar over selected words in a title being edited (BD-10): the
 * colours, then bold, italic, underline, strike through and highlight. It
 * changes only the selected words. A colour or switch that is on shows
 * pressed, and pressing it again takes it off.
 *
 * The colours (BD-11): the board's 8, or the ones the app around the board
 * hands in (`setStyleBarColors`, the gauntlet whiteboard), then the "+"
 * that opens the same custom-colour picker card and list colours have, then
 * this browser's recent custom colours. A colour dragged in the picker shows
 * on the words at once; it joins the recent colours when the picker closes.
 *
 * Portalled to the page, like SelectionMenu: a card carries a transform and
 * sits in scroll boxes. Presses on it never take the focus (the selection
 * stays) and stop at its edge, so they never reach the card's drag listeners
 * through the React tree. The picker is the exception: its shade area and
 * hex box need the focus, so `onPickerOpenChange` tells the title to hold
 * the words while it is open.
 */
export function StyleBar({ at, active, onChange, onPickerOpenChange, barRef }: StyleBarProps) {
  const hostColors = useStyleBarColorsStore((state) => state.colors);
  const recent = useRecentColors();
  const rememberColor = useRememberColor();
  const [pickerStart, setPickerStart] = useState<HexColor | null>(null);
  const [picked, setPicked] = useState<HexColor | null>(null);
  const pickerRef = useRef<HTMLDivElement>(null);
  // The last colour tried in the picker, remembered once it closes (or the
  // edit ends): a drag tries dozens, and only where it stopped is kept.
  const pickedRef = useRef<HexColor | null>(null);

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

  // The edit ended with the picker open: still keep where it stopped.
  useEffect(
    () => () => {
      if (pickedRef.current) rememberColor(pickedRef.current);
    },
    [rememberColor],
  );

  const base: readonly ItemColor[] = hostColors ?? PALETTE_COLORS;
  // A custom colour already on the words shows as a swatch even when it is
  // not (or no longer) among the recent ones, as in ColorSwatchPicker.
  const customs: readonly ItemColor[] = [
    ...(active.c && !base.includes(active.c) && !recent.includes(active.c as HexColor) ? [active.c] : []),
    ...recent.filter((color) => !base.includes(color)),
  ];

  function openPicker() {
    setPickerStart(active.c && isHexColor(active.c) ? active.c : startingColor(active.c));
    onPickerOpenChange(true);
  }

  function closePicker() {
    if (pickedRef.current) rememberColor(pickedRef.current);
    pickedRef.current = null;
    setPicked(null);
    setPickerStart(null);
    onPickerOpenChange(false);
  }

  function tryColor(color: HexColor) {
    pickedRef.current = color;
    setPicked(color);
    onChange({ kind: "color", color });
  }

  function pickSwatch(color: ItemColor, on: boolean) {
    onChange({ kind: "color", color: on ? null : color });
    if (!on && isHexColor(color)) rememberColor(color);
  }

  const inPicker = (event: React.SyntheticEvent) =>
    event.target instanceof Node && Boolean(pickerRef.current?.contains(event.target));
  const stop = (event: React.SyntheticEvent) => event.stopPropagation();
  const keep = (event: React.SyntheticEvent) => {
    // The picker's shade area and hex box take the focus like any control.
    if (!inPicker(event)) event.preventDefault();
    event.stopPropagation();
  };

  const swatch = (color: ItemColor) => {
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
        onClick={() => pickSwatch(color, on)}
      />
    );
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
      onKeyDown={(event) => {
        event.stopPropagation();
        // Escape in the picker closes it and goes back to the words.
        if (!pickerStart) return;
        if (event.key === "Escape") {
          event.preventDefault();
          closePicker();
        }
        // Enter in the hex box confirms it (CustomColorPicker) and puts the
        // focus back in the title; left alone, the browser would then type
        // that same Enter over the selected words.
        if (event.key === "Enter") event.preventDefault();
      }}
    >
      <div className={styles.row}>
        {base.map(swatch)}
        <button
          type="button"
          className={`${styles.swatch} ${styles.custom}`}
          aria-label="Pick any colour"
          aria-expanded={pickerStart !== null}
          title="Pick any colour"
          onClick={() => (pickerStart ? closePicker() : openPicker())}
        >
          +
        </button>
        {customs.map(swatch)}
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
      </div>
      {pickerStart && (
        <div ref={pickerRef} className={styles.picker}>
          <CustomColorPicker
            color={picked ?? pickerStart}
            onDraftChange={tryColor}
            onConfirm={(color) => {
              tryColor(color);
              closePicker();
            }}
          />
        </div>
      )}
    </div>,
    document.body,
  );
}
