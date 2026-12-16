import { useEffect, useRef, useState, type ReactNode } from "react";

import { linkLabel, splitLinks, type TextSegment } from "../domain/links";
import {
  applyStyle,
  fromSegs,
  sameSegs,
  segsFor,
  segText,
  styleOfRange,
  trimSegs,
  type Seg,
  type StyleChange,
  type TextFmt,
} from "../domain/styledText";

import { SelectionMenu } from "./SelectionMenu";
import { StyleBar } from "./StyleBar";
import { readSegsFromDom, renderSegs, selectionOffsets, selectOffsets, STYLED_CLASS, styleAttributes, styleVars } from "./styledTextDom";
import { useClickAway } from "./useClickAway";

import styles from "./InlineEditable.module.css";

interface InlineEditableProps {
  readonly value: string;
  /** `fmt` is the new styled version, only in a `styled` field (absent: plain). */
  readonly onCommit: (value: string, fmt?: Seg[]) => void;
  readonly ariaLabel: string;
  readonly className?: string;
  /** Also switches Enter from "commit" to an ordinary newline, and enables
      `placeholder`. */
  readonly multiline?: boolean;
  /** Whether committing an empty value is allowed. Card and list titles may
      be blank; a board's name may not, because the switcher would have
      nothing to show. A multiline field like a description is always
      clearable. */
  readonly allowEmpty?: boolean;
  readonly placeholder?: string;
  /** Show web addresses in the read-only view as clickable links (opening in
      a new tab). Off for titles: clicking a title renames it, and a link
      there would fight that. Editing always shows the raw text. */
  readonly linkify?: boolean;
  /** Offered in a menu when text is selected while editing and then
      right-clicked. Picking one ends the edit *without* saving the draft,
      so the action is handed the draft and the selection and must save
      whatever it changes itself -- that is what lets a move out of a title
      be a single undo step instead of "save title, then move". */
  readonly selectionActions?: readonly SelectionAction[];
  /** Words of the text can be styled (BD-10): edited in a box where
      selecting words shows the style bar, and shown with their styles.
      `fmt` is the value's styled version (domain/styledText.ts). */
  readonly styled?: boolean;
  readonly fmt?: TextFmt;
}

export interface SelectionAction {
  readonly label: string;
  readonly hint?: string;
  /** `segs`: the draft's styled version, in a `styled` field. */
  readonly onPick: (draft: string, start: number, end: number, segs?: readonly Seg[]) => void;
}

/** How much of the selection the menu's heading quotes. */
const HEADING_QUOTE_LENGTH = 32;

/**
 * A generic click-to-edit text control.
 *
 * It lives in `components/`, not `features/`: it knows nothing about lists or
 * cards, only how to turn a string into an editable field and back. Anything
 * in the app that needs "click text, edit it, Enter to keep it" reuses this
 * rather than growing its own version.
 *
 * Editing state (`isEditing`, `draft`) is local component state, not store
 * state. It is transient and belongs to exactly one component instance --
 * putting it in the store would mean every keystroke writes to Zustand and
 * re-renders every subscriber of that slice, not just this field.
 *
 * The textarea autosizes with a pure-CSS trick rather than a resize
 * listener: an invisible `::after` element in the same grid cell mirrors the
 * typed text via `attr(data-value)`, so the grid row grows to fit it and the
 * textarea (stacked on the same cell) grows with it. No measurement code, no
 * layout thrashing.
 *
 * A `<textarea>` rather than a single-line `<input>`, because a card or list
 * title wraps onto multiple lines once it is long enough -- the editable
 * field needs to wrap the same way the static text does, and only a textarea
 * grows in height to match.
 *
 * A `styled` field (card and list titles, BD-10) is edited in an editable
 * box instead, because only that can show some words in a colour or bold
 * while typing. Its draft is kept as segments (domain/styledText.ts), read
 * back from the box on every change; selecting words shows `StyleBar`.
 */
export function InlineEditable({
  value,
  onCommit,
  ariaLabel,
  className,
  multiline = false,
  allowEmpty = false,
  placeholder,
  linkify = false,
  selectionActions,
  styled = false,
  fmt,
}: InlineEditableProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  // A styled field's draft with its styles; `draft` is its plain text.
  const [segs, setSegs] = useState<Seg[]>([]);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  // A styled field's editable box (see the file comment).
  const editorRef = useRef<HTMLDivElement>(null);
  const fieldRef = useRef<HTMLSpanElement>(null);
  // Set once an edit has ended, so the blur that follows a click away (the
  // same press) does not commit it a second time.
  const endedRef = useRef(false);
  // Set when Enter or Esc ends an edit, so focus can go back to whatever
  // owned this field once the textarea is gone -- see the effect below.
  const returnFocusRef = useRef<HTMLElement | null>(null);
  // The selection menu, while open. The ref mirrors it synchronously: the
  // menu takes focus as it opens, which blurs the textarea before React
  // re-renders, and that blur must not end the edit.
  const [menu, setMenu] = useState<{ x: number; y: number; start: number; end: number } | null>(null);
  const menuOpenRef = useRef(false);
  // The style bar over selected words in a styled field, while there are some.
  const [bar, setBar] = useState<StyleBarAt | null>(null);
  const barRef = useRef<HTMLDivElement>(null);
  // While the bar's custom-colour picker is open (BD-11) the focus may be in
  // the picker, so the selection is gone from the box: these are the words
  // it colours, held from when it opened. The edit stays open meanwhile.
  const pickingRef = useRef<{ start: number; end: number } | null>(null);

  useEffect(() => {
    if (isEditing) return;
    // Ending an edit from the keyboard should leave the keyboard where it
    // was, not on the page: the nearest focusable ancestor (a card, a list
    // header) takes focus back. Done here, after the textarea has unmounted,
    // because moving focus while it is still mounted would fire its blur and
    // commit the edit a second time. A blur (clicking elsewhere) sets
    // nothing, so it never pulls focus back.
    returnFocusRef.current?.focus();
    returnFocusRef.current = null;
  }, [isEditing]);

  useEffect(() => {
    if (!isEditing) return;
    if (styled) {
      const el = editorRef.current;
      if (!el) return;
      // Drawn once as the edit starts; from then on the box is the
      // browser's, read back on every change (never redrawn while typing,
      // so the caret stays where it is).
      renderSegs(el, segsFor(value, fmt));
      el.focus();
      const length = segsFor(value, fmt).map(segText).join("").length;
      selectOffsets(el, multiline ? length : 0, length);
      return;
    }
    const el = textareaRef.current;
    if (!el) return;
    el.focus();
    // Select-all on open suits a title -- short enough that retyping the
    // whole thing is the common case. A multiline field is the opposite:
    // selecting everything would mean the very next keystroke wipes out a
    // paragraph instead of continuing it. `focus()` alone leaves the caret at
    // position 0, which has the same problem in reverse -- typing would
    // insert before the existing text rather than continue it -- so this
    // places it at the end explicitly instead of relying on a browser
    // default.
    if (multiline) {
      el.setSelectionRange(el.value.length, el.value.length);
    } else {
      el.select();
    }
    // Only when an edit starts: `value` and `fmt` are what it starts from.
  }, [isEditing, multiline, styled]);

  // A reload or tab close does not blur the field, so without this a draft
  // still open in the textarea never reaches `onCommit` and is lost. When
  // the page is being hidden, hand the draft over now (the field stays
  // open, so a plain tab switch can carry on typing). Capture phase on
  // `window` runs this before the store's own pagehide/visibilitychange
  // listeners, which flush pending saves -- so the commit is in the store
  // by the time they write it out.
  const latest = useRef({ draft, segs, value, fmt, onCommit, multiline, allowEmpty, styled });
  latest.current = { draft, segs, value, fmt, onCommit, multiline, allowEmpty, styled };
  useEffect(() => {
    if (!isEditing) return;
    const save = () => {
      const change = pendingChange(latest.current);
      if (change) latest.current.onCommit(change.text, change.fmt);
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") save();
    };
    window.addEventListener("pagehide", save, { capture: true });
    window.addEventListener("visibilitychange", onVisibility, { capture: true });
    return () => {
      window.removeEventListener("pagehide", save, { capture: true });
      window.removeEventListener("visibilitychange", onVisibility, { capture: true });
    };
  }, [isEditing]);

  // A styled field: the style bar follows the selection, shown while words
  // in the box are selected. The browser's own formatting (Ctrl+B from its
  // menus, say) is turned away: styles only come from here, so they always
  // read back as the board's colours and switches.
  useEffect(() => {
    if (!styled || !isEditing) return;
    const el = editorRef.current;
    if (!el) return;
    const update = () => {
      // The picker holds the bar on its words (see pickingRef).
      if (pickingRef.current) return;
      const selection = document.getSelection();
      const offsets = selectionOffsets(el);
      if (!selection || selection.rangeCount === 0 || document.activeElement !== el || !offsets || offsets.start === offsets.end) {
        setBar(null);
        return;
      }
      const box = selection.getRangeAt(0).getBoundingClientRect();
      setBar({ at: { left: box.left, top: box.top, bottom: box.bottom }, ...offsets });
    };
    const noBrowserFormatting = (event: InputEvent) => {
      if (event.inputType.startsWith("format")) event.preventDefault();
    };
    document.addEventListener("selectionchange", update);
    window.addEventListener("scroll", update, true);
    el.addEventListener("beforeinput", noBrowserFormatting);
    return () => {
      document.removeEventListener("selectionchange", update);
      window.removeEventListener("scroll", update, true);
      el.removeEventListener("beforeinput", noBrowserFormatting);
      setBar(null);
    };
  }, [styled, isEditing]);

  function startEditing() {
    endedRef.current = false;
    pickingRef.current = null;
    setDraft(value);
    setSegs(segsFor(value, fmt));
    setIsEditing(true);
  }

  function commit() {
    if (endedRef.current) return;
    endedRef.current = true;
    setIsEditing(false);
    const change = pendingChange({ draft, segs, value, fmt, multiline, allowEmpty, styled });
    if (change) onCommit(change.text, change.fmt);
  }

  /** A styled field's box read back into the draft. */
  function readEditor() {
    const el = editorRef.current;
    if (!el) return;
    const next = readSegsFromDom(el);
    setSegs(next);
    setDraft(next.map(segText).join(""));
  }

  /** One change from the style bar or a shortcut, to the selected words. */
  function applyChange(change: StyleChange) {
    const el = editorRef.current;
    const held = pickingRef.current;
    const offsets = held ?? (el ? selectionOffsets(el) : null);
    if (!el || !offsets || offsets.start === offsets.end) return;
    const next = applyStyle(segs, offsets.start, offsets.end, change);
    renderSegs(el, next);
    // With the picker open the focus stays there; the words are selected
    // again when it closes.
    if (!held) selectOffsets(el, offsets.start, offsets.end);
    setSegs(next);
  }

  /** The bar's picker opened (hold the selected words) or closed (select
      them again in the box, which shows the bar there as before). */
  function handlePickerOpenChange(open: boolean) {
    const el = editorRef.current;
    if (open) {
      if (bar) pickingRef.current = { start: bar.start, end: bar.end };
      return;
    }
    const held = pickingRef.current;
    pickingRef.current = null;
    if (!el || !held || endedRef.current) return;
    el.focus();
    selectOffsets(el, held.start, held.end);
  }

  function closeMenu() {
    menuOpenRef.current = false;
    setMenu(null);
  }

  function openMenu(event: React.MouseEvent<HTMLElement>) {
    if (!selectionActions?.length) return;
    const offsets =
      event.currentTarget instanceof HTMLTextAreaElement
        ? { start: event.currentTarget.selectionStart, end: event.currentTarget.selectionEnd }
        : selectionOffsets(event.currentTarget);
    // No selection: leave the right-click to the card (it toggles thots).
    if (!offsets || !draft.slice(offsets.start, offsets.end).trim()) return;
    event.preventDefault();
    event.stopPropagation();
    menuOpenRef.current = true;
    setMenu({ x: event.clientX, y: event.clientY, ...offsets });
  }

  // Escape (or the board scrolling) goes back to editing with the same text
  // still selected; a press in the field itself just carries on editing;
  // a press anywhere else ends the edit as any click away does.
  function dismissMenu(target: EventTarget | null) {
    if (!menu) return;
    closeMenu();
    const el = styled ? editorRef.current : textareaRef.current;
    if (target === el || (el && target instanceof Node && el.contains(target))) return;
    if (target === null) {
      el?.focus();
      if (el instanceof HTMLTextAreaElement) el.setSelectionRange(menu.start, menu.end);
      else if (el) selectOffsets(el, menu.start, menu.end);
      return;
    }
    commit();
  }

  function cancel() {
    endedRef.current = true;
    setDraft(value);
    setIsEditing(false);
  }

  // A press anywhere outside the field keeps what was typed, as Enter does
  // (owner, 2026-10-21), even where that press never blurs the field. Not
  // while the selection menu is open: a press there is the menu's. A press
  // on the style bar is the field's own.
  useClickAway(
    fieldRef,
    isEditing,
    () => {
      if (!menuOpenRef.current) commit();
    },
    barRef,
  );

  /** Keys while editing, the same for the textarea and the styled box. */
  function handleKeyDown(event: React.KeyboardEvent<HTMLElement>) {
    // The card article this sits inside spreads dnd-kit's drag
    // listeners across itself, and dnd-kit's KeyboardSensor treats
    // Space as a drag-activation key. Left alone, every space bubbles
    // up from here and gets hijacked into starting a keyboard drag
    // instead of typing -- stopping propagation keeps all keys local
    // to the field being edited.
    event.stopPropagation();
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      returnFocusRef.current = event.currentTarget.closest<HTMLElement>("[tabindex]");
      commit();
    } else if (event.key === "Escape") {
      event.preventDefault();
      returnFocusRef.current = event.currentTarget.closest<HTMLElement>("[tabindex]");
      cancel();
    } else if (styled && event.key === "Enter") {
      // Shift+Enter: a line break, as in the textarea (not a new block).
      event.preventDefault();
      document.execCommand("insertLineBreak");
    } else if (styled && (event.ctrlKey || event.metaKey) && !event.altKey && STYLE_KEYS[event.key.toLowerCase()]) {
      // Ctrl+B / I / U turn bold, italic or underline on or off for the
      // selected words, as the bar's buttons do.
      event.preventDefault();
      const flag = STYLE_KEYS[event.key.toLowerCase()];
      const el = editorRef.current;
      const offsets = el ? selectionOffsets(el) : null;
      if (offsets && offsets.start < offsets.end) {
        applyChange({ kind: "flag", flag, on: !styleOfRange(segs, offsets.start, offsets.end)[flag] });
      }
    }
  }

  if (!isEditing) {
    const isPlaceholder = !value && Boolean(placeholder);
    // The text in pieces: each one plain or a link, with its style when the
    // field is styled. A field with neither shows its text as one piece.
    const pieces = (styled ? segsFor(value, fmt) : [value]).flatMap((seg) => {
      const style = typeof seg === "string" ? undefined : seg[1];
      const parts: readonly TextSegment[] = linkify ? splitLinks(segText(seg)) : [{ type: "text", text: segText(seg) }];
      return parts.map((part) => ({ part, style }));
    });
    const content: ReactNode[] = pieces.map(({ part, style }, index) => {
      const node =
        part.type === "text" ? (
          part.text
        ) : (
          <a
            key={index}
            className={styles.link}
            href={part.href}
            title={part.href}
            target="_blank"
            rel="noopener noreferrer"
            draggable={false}
            // The gauntlet whiteboard opens it from a board only shown
            // (that board ignores the pointer).
            data-link-open=""
            // A click on a link opens it; it must not also reach the
            // field's onClick and switch to editing.
            onClick={(event) => event.stopPropagation()}
          >
            {linkLabel(part.text)}
          </a>
        );
      return style ? (
        <span key={index} className={STYLED_CLASS} style={styleVars(style)} {...styleAttributes(style)}>
          {node}
        </span>
      ) : (
        node
      );
    });

    if (pieces.some(({ part }) => part.type === "link")) {
      // An <a> cannot live inside a <button>, so a value that contains links
      // gets a div standing in for the button. Only these get the div: text
      // without links keeps the plain button below, exactly as before.
      return (
        <div
          role="button"
          tabIndex={0}
          // The text as shown, a click away from being edited: how the
          // gauntlet whiteboard finds it (never by its label).
          data-inline-display=""
          className={[styles.display, className].filter(Boolean).join(" ")}
          onClick={startEditing}
          onKeyDown={(event) => {
            // Enter on a focused link bubbles up here; only act on keys
            // pressed on the field itself. Space is also stopped so
            // dnd-kit's KeyboardSensor does not start a drag from it.
            if (event.target !== event.currentTarget) return;
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              event.stopPropagation();
              startEditing();
            }
          }}
          aria-label={ariaLabel}
        >
          {content}
        </div>
      );
    }

    return (
      <button
        type="button"
        data-inline-display=""
        className={[
          styles.display,
          isPlaceholder && styles.placeholder,
          className,
        ]
          .filter(Boolean)
          .join(" ")}
        onClick={startEditing}
        aria-label={ariaLabel}
      >
        {value ? content : placeholder}
      </button>
    );
  }

  const selectionMenu = menu && selectionActions && (
    <SelectionMenu
      x={menu.x}
      y={menu.y}
      heading={quote(draft.slice(menu.start, menu.end))}
      items={selectionActions.map((action) => ({
        label: action.label,
        hint: action.hint,
        onPick: () => {
          closeMenu();
          endedRef.current = true;
          setIsEditing(false);
          action.onPick(draft, menu.start, menu.end, styled ? segs : undefined);
        },
      }))}
      onDismiss={dismissMenu}
    />
  );

  if (styled) {
    // An editable box rather than a textarea: a textarea can only show its
    // text in one style. It holds no React children, so React never
    // redraws what the browser is editing.
    return (
      <span ref={fieldRef} className={[styles.styledField, className].filter(Boolean).join(" ")}>
        <div
          ref={editorRef}
          className={styles.editor}
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline={multiline}
          aria-label={ariaLabel}
          data-styled-field=""
          onInput={readEditor}
          onBlur={() => {
            if (!menuOpenRef.current && !pickingRef.current) commit();
          }}
          onContextMenu={openMenu}
          // As the textarea's below: a press in the field must not start a drag.
          // A press back in the words while the bar's picker is open closes
          // the bar (and its picker); selecting words shows a new one.
          onPointerDown={(event) => {
            event.stopPropagation();
            if (pickingRef.current) {
              pickingRef.current = null;
              setBar(null);
            }
          }}
          onKeyDown={handleKeyDown}
          // A paste comes in as plain text: styles only come from the bar.
          onPaste={(event) => {
            event.preventDefault();
            document.execCommand("insertText", false, event.clipboardData.getData("text/plain"));
          }}
          onDrop={(event) => event.preventDefault()}
        />
        {bar && (
          <StyleBar
            at={bar.at}
            active={styleOfRange(segs, bar.start, bar.end)}
            onChange={applyChange}
            onPickerOpenChange={handlePickerOpenChange}
            barRef={barRef}
          />
        )}
        {selectionMenu}
      </span>
    );
  }

  return (
    <span
      ref={fieldRef}
      className={[styles.autosize, className].filter(Boolean).join(" ")}
      data-value={draft || " "}
    >
      <textarea
        ref={textareaRef}
        className={styles.textarea}
        value={draft}
        rows={1}
        placeholder={placeholder}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => {
          if (!menuOpenRef.current) commit();
        }}
        onContextMenu={openMenu}
        // The pointer equivalent of the keydown guard: a press inside
        // the field -- placing the caret, drag-selecting text -- must not
        // reach the card's or list header's drag listeners, or moving the
        // pointer a few pixels picks the whole card up. While editing, the
        // field is locked in place; outside it, dragging works as normal.
        onPointerDown={(event) => event.stopPropagation()}
        onKeyDown={handleKeyDown}
        aria-label={ariaLabel}
      />
      {selectionMenu}
    </span>
  );
}

interface StyleBarAt {
  readonly at: { readonly left: number; readonly top: number; readonly bottom: number };
  readonly start: number;
  readonly end: number;
}

/** Ctrl / Cmd + these keys turn a switch on or off in a styled field. */
const STYLE_KEYS: Readonly<Record<string, "b" | "i" | "u">> = { b: "b", i: "i", u: "u" };

/** What an edit would save: the trimmed text (and, in a styled field, its
    styles), or `null` when nothing changed or the text may not be empty. */
function pendingChange(edit: {
  readonly draft: string;
  readonly segs: readonly Seg[];
  readonly value: string;
  readonly fmt?: TextFmt;
  readonly multiline: boolean;
  readonly allowEmpty: boolean;
  readonly styled: boolean;
}): { text: string; fmt?: Seg[] } | null {
  const change = edit.styled ? fromSegs(trimSegs(edit.segs)) : { text: edit.draft.trim() };
  const unchanged =
    change.text === edit.value &&
    (!edit.styled || sameSegs(change.text ? (change.fmt ?? [change.text]) : [], segsFor(edit.value, edit.fmt)));
  if (unchanged) return null;
  if (!edit.multiline && !edit.allowEmpty && !change.text) return null;
  return change;
}

/** The selection as the menu's heading shows it: quoted, on one line, cut short. */
function quote(text: string): string {
  const line = text.trim().replace(/\s+/g, " ");
  const short =
    line.length > HEADING_QUOTE_LENGTH ? `${line.slice(0, HEADING_QUOTE_LENGTH - 1).trimEnd()}…` : line;
  return `“${short}”`;
}
