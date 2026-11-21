import { useEffect, useRef, useState } from "react";

import { linkLabel, splitLinks } from "../domain/links";

import { SelectionMenu } from "./SelectionMenu";
import { useClickAway } from "./useClickAway";

import styles from "./InlineEditable.module.css";

interface InlineEditableProps {
  readonly value: string;
  readonly onCommit: (value: string) => void;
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
}

export interface SelectionAction {
  readonly label: string;
  readonly hint?: string;
  readonly onPick: (draft: string, start: number, end: number) => void;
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
}: InlineEditableProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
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
  }, [isEditing, multiline]);

  // A reload or tab close does not blur the field, so without this a draft
  // still open in the textarea never reaches `onCommit` and is lost. When
  // the page is being hidden, hand the draft over now (the field stays
  // open, so a plain tab switch can carry on typing). Capture phase on
  // `window` runs this before the store's own pagehide/visibilitychange
  // listeners, which flush pending saves -- so the commit is in the store
  // by the time they write it out.
  const latest = useRef({ draft, value, onCommit, multiline, allowEmpty });
  latest.current = { draft, value, onCommit, multiline, allowEmpty };
  useEffect(() => {
    if (!isEditing) return;
    const save = () => {
      const { draft, value, onCommit, multiline, allowEmpty } = latest.current;
      const trimmed = draft.trim();
      if (trimmed === value) return;
      if (!multiline && !allowEmpty && !trimmed) return;
      onCommit(trimmed);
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

  function startEditing() {
    endedRef.current = false;
    setDraft(value);
    setIsEditing(true);
  }

  function commit() {
    if (endedRef.current) return;
    endedRef.current = true;
    setIsEditing(false);
    const trimmed = draft.trim();
    if (trimmed === value) return;
    if (!multiline && !allowEmpty && !trimmed) return;
    onCommit(trimmed);
  }

  function closeMenu() {
    menuOpenRef.current = false;
    setMenu(null);
  }

  function openMenu(event: React.MouseEvent<HTMLTextAreaElement>) {
    if (!selectionActions?.length) return;
    const { selectionStart: start, selectionEnd: end } = event.currentTarget;
    // No selection: leave the right-click to the card (it toggles thots).
    if (!draft.slice(start, end).trim()) return;
    event.preventDefault();
    event.stopPropagation();
    menuOpenRef.current = true;
    setMenu({ x: event.clientX, y: event.clientY, start, end });
  }

  // Escape (or the board scrolling) goes back to editing with the same text
  // still selected; a press in the field itself just carries on editing;
  // a press anywhere else ends the edit as any click away does.
  function dismissMenu(target: EventTarget | null) {
    if (!menu) return;
    closeMenu();
    const el = textareaRef.current;
    if (target === el) return;
    if (target === null) {
      el?.focus();
      el?.setSelectionRange(menu.start, menu.end);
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
  // while the selection menu is open: a press there is the menu's.
  useClickAway(fieldRef, isEditing, () => {
    if (!menuOpenRef.current) commit();
  });

  if (!isEditing) {
    const isPlaceholder = !value && Boolean(placeholder);
    const segments = linkify ? splitLinks(value) : [];

    if (segments.some((segment) => segment.type === "link")) {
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
          {segments.map((segment, index) =>
            segment.type === "text" ? (
              segment.text
            ) : (
              <a
                key={index}
                className={styles.link}
                href={segment.href}
                title={segment.href}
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
                {linkLabel(segment.text)}
              </a>
            ),
          )}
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
        {value || placeholder}
      </button>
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
        // The pointer equivalent of the keydown guard below: a press inside
        // the field -- placing the caret, drag-selecting text -- must not
        // reach the card's or list header's drag listeners, or moving the
        // pointer a few pixels picks the whole card up. While editing, the
        // field is locked in place; outside it, dragging works as normal.
        onPointerDown={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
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
          }
        }}
        aria-label={ariaLabel}
      />
      {menu && selectionActions && (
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
              action.onPick(draft, menu.start, menu.end);
            },
          }))}
          onDismiss={dismissMenu}
        />
      )}
    </span>
  );
}

/** The selection as the menu's heading shows it: quoted, on one line, cut short. */
function quote(text: string): string {
  const line = text.trim().replace(/\s+/g, " ");
  const short =
    line.length > HEADING_QUOTE_LENGTH ? `${line.slice(0, HEADING_QUOTE_LENGTH - 1).trimEnd()}…` : line;
  return `“${short}”`;
}
