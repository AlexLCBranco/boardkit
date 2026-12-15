import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { CornerUpRight, Palette, StickyNote, Trash2 } from "lucide-react";
import { memo, useEffect, useRef, useState, type CSSProperties } from "react";

import { CustomizePanel } from "../../components/CustomizePanel";
import { InlineEditable, type SelectionAction } from "../../components/InlineEditable";
import { LinkIcon } from "../../components/LinkIcon";
import { SelectionMenu, type SelectionMenuItem } from "../../components/SelectionMenu";
import { DropdownMenu, DropdownMenuTrigger } from "../../components/ui/dropdown-menu";
import { inkOf, specOf } from "../../domain/cardKinds";
import { accentCss } from "../../domain/colors";
import { highlightStyleOf } from "../../domain/highlight";
import { formatNumber } from "../../domain/numberStyle";
import { nextCheck } from "../../domain/check";
import { thotPreview, thotsLabel, type ColumnThotsMode, type ThotsSlot } from "../../domain/thots";
import { cardLooksCut } from "../../domain/status";
import type { CardId, ItemColor, ListId, NumberFormat } from "../../domain/types";
import {
  useCard,
  useDeleteCard,
  useIsCardSelected,
  useListColor,
  useRenameCard,
  useSetCardCheck,
  useSetCardColor,
  useSetCardsHighlight,
  useSetCardsHighlightStyle,
  useSetCardKind,
  useSetCardsNumberEmphasis,
  useSetCardDescription,
  useSetCardPostgameDescription,
  useMoveTitleTextToThots,
} from "../../store/selectors";
import { useBoardApi } from "../../store/boardContext";
import { useResolvedTheme } from "../../store/themeStore";
import { guardTrash } from "../../store/trashWarningStore";
import { sortableTransition } from "../../styles/motion";
import styles from "./CardItem.module.css";
import { CheckCircle } from "./CheckCircle";
import { StatusBadge } from "./StatusBadge";
import { unscaled, useDragScale } from "./DragContext";
import { linkMenuItems } from "./links";
import { CardTransferContent } from "./TransferMenus";

/** What each hover button is called: read out by screen readers and shown as
    the button's tooltip, so the two can never disagree. The thots button's
    name depends on the card (see `thotsToggleLabel`). */
const ACTION_LABELS = {
  customise: "Customise card",
  move: "Move or copy card to another board",
  delete: "Delete card",
} as const;

interface CardItemProps {
  readonly cardId: CardId;
  readonly listId: ListId;
  /** The list's bulk thots cycle (see ListColumn) -- applied here via
      effect, below, so it overrides this card's own open/slot state
      whenever the list-wide control changes, without taking away this
      card's ability to be toggled individually the rest of the time. */
  readonly thotsMode: ColumnThotsMode;
  /** This card's display number, or `null` for a type that isn't numbered.
      Numbered by the column in one pass (domain/numbering.ts) and handed
      down as a primitive, so only cards whose number changed re-render. */
  readonly number: number | null;
  /** The list's number format, passed down as a primitive for the same
      reason as `number`. */
  readonly numberFormat?: NumberFormat;
  /** Whether the card's list looks cut (domain/status.ts), a boolean so a
      list's status change re-renders its cards but nothing else does. */
  readonly listCut: boolean;
  /** Whether the card's list has check circles turned on. */
  readonly hasChecks: boolean;
  /** Whether the card's list gives it one thots box instead of two. */
  readonly singleThots: boolean;
}

/**
 * One card.
 *
 * It takes an id, not a card object, and reads its own data from the store.
 * That inversion is what makes the board scale: the parent column renders a
 * list of ids it already has, so adding a card re-renders the column but not
 * its existing siblings, and editing a card re-renders only that card.
 *
 * `listId` is a second prop because deletion needs it -- a card's own record
 * has no back-reference to its list, so `deleteCard` needs to be told which
 * `cardOrder` array to splice it out of.
 *
 * `memo` completes the picture. The only props are two string ids, so when
 * the column re-renders for an unrelated reason every untouched card bails
 * out on a shallow prop comparison.
 */
function CardItemImpl({
  cardId,
  listId,
  thotsMode,
  number,
  numberFormat,
  listCut,
  hasChecks,
  singleThots,
}: CardItemProps) {
  const card = useCard(cardId);
  const renameCard = useRenameCard();
  const deleteCard = useDeleteCard();
  const setCardColor = useSetCardColor();
  const setCardCheck = useSetCardCheck();
  const setCardKind = useSetCardKind();
  const setCardsHighlight = useSetCardsHighlight();
  const setCardsHighlightStyle = useSetCardsHighlightStyle();
  const setCardsNumberEmphasis = useSetCardsNumberEmphasis();
  const setCardDescription = useSetCardDescription();
  const setCardPostgameDescription = useSetCardPostgameDescription();
  const moveTitleTextToThots = useMoveTitleTextToThots();
  const isSelected = useIsCardSelected(cardId);
  const boardApi = useBoardApi();
  // The right-click menu, while open: where it opened.
  const [menuAt, setMenuAt] = useState<{ x: number; y: number } | null>(null);

  const listColor = useListColor(listId);

  const [isCustomizeOpen, setIsCustomizeOpen] = useState(false);
  // A colour being tried in the customise panel's picker, shown before it is
  // saved. Local to this card, so previewing re-renders this card alone and
  // never touches the store, the undo stack or the disk.
  const [previewColor, setPreviewColor] = useState<ItemColor | null>(null);
  // The same, for the highlight picker.
  const [previewHighlight, setPreviewHighlight] = useState<ItemColor | null>(null);
  const customizeTriggerRef = useRef<HTMLButtonElement>(null);
  // Collapsed by default so a description doesn't inflate every card's
  // height on a board with hundreds of them -- purely local, ephemeral
  // display state, not worth persisting across a reload. `thotsSlot` is the
  // same kind of state: which of the two fields is currently shown, not
  // which ones exist -- that lives on the card itself.
  const [isDescriptionOpen, setIsDescriptionOpen] = useState(false);
  const [chosenThotsSlot, setThotsSlot] = useState<ThotsSlot>("pregame");
  // A single-thots list only ever shows the pregame field. The chosen slot
  // is kept, so switching the list back to double returns to it.
  const thotsSlot: ThotsSlot = singleThots ? "pregame" : chosenThotsSlot;

  // What this card's type allows, read from one table (domain/cardKinds.ts)
  // so nothing here checks `kind === "divider"`. A type without thots keeps
  // the text and the open/closed state, and simply doesn't show them.
  const spec = specOf(card);
  const showsThots = spec.hasThots && isDescriptionOpen;

  const thotsToggleLabel = `${isDescriptionOpen ? "Hide" : "Show"} ${thotsLabel(thotsSlot, singleThots)}`;

  function flipThotsSlot() {
    setThotsSlot((slot) => (slot === "pregame" ? "postgame" : "pregame"));
    setIsDescriptionOpen(true);
  }

  // Right-clicking selected text in the title offers to move it into a
  // thots box: one choice in a single-thots list, pregame or postgame in a
  // double one, each hinting at what that box already holds. The box opens
  // afterwards, so the moved text is seen landing.
  const slots: readonly ThotsSlot[] = singleThots ? ["pregame"] : ["pregame", "postgame"];
  const thotsMoveActions: SelectionAction[] = slots.map((slot) => ({
    label: `Move to ${thotsLabel(slot, singleThots)}`,
    hint: thotPreview(slot === "pregame" ? card.description : card.postgameDescription),
    onPick: (draft, start, end, segs) => {
      moveTitleTextToThots(cardId, draft, start, end, slot, segs);
      setThotsSlot(slot);
      setIsDescriptionOpen(true);
    },
  }));

  // Reruns only when the list's bulk control (ListColumn's `columnThotsMode`)
  // actually changes, forcing every card in the list to the same slot in
  // one stroke. Between those changes, this card's own controls are free to
  // diverge again -- the effect doesn't run just because local state does.
  useEffect(() => {
    if (thotsMode === "hidden") {
      setIsDescriptionOpen(false);
      return;
    }
    setThotsSlot(thotsMode);
    setIsDescriptionOpen(true);
  }, [thotsMode]);

  // Right-click opens the card's own menu instead of the browser's: its
  // thots (the only way in while they're collapsed, since the row below
  // isn't in the DOM at all until then) and its link (owner, 2026-10-23).
  // Always intercepted, so the native menu never shows on a card.
  function handleCardContextMenu(event: React.MouseEvent<HTMLElement>) {
    event.preventDefault();
    setMenuAt({ x: event.clientX, y: event.clientY });
  }

  const menuItems = (at: { x: number; y: number }): SelectionMenuItem[] => [
    ...(spec.hasThots
      ? [{ label: `${isDescriptionOpen ? "Hide" : "Show"} ${thotsLabel(thotsSlot, singleThots)}`, onPick: () => setIsDescriptionOpen((open) => !open) }]
      : []),
    ...linkMenuItems(boardApi.getState(), { kind: "card", cardId }, at),
  ];

  // `data: { listId }` is read back in DragContext's onDragEnd -- a card
  // carries no list back-reference in the store, so the drag data is the
  // only place that membership is available at drop time.
  const dragScale = useDragScale();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: cardId,
    data: { type: "card", listId },
    transition: sortableTransition,
  });

  // A card's own colour overrides the list's cascaded `--list-accent`; with
  // no colour of its own, `--card-accent` is simply left unset and the CSS
  // fallback in CardItem.module.css tints the card with the list's accent
  // instead.
  const color = previewColor ?? card.color;
  // A highlight is a border colour plus a style; `data-highlight` picks the
  // style's CSS, `--card-highlight` feeds it the colour. A type with no
  // border to draw on (a divider) keeps its highlight but doesn't show it.
  const highlight = previewHighlight ?? card.highlight;
  const highlightStyle = spec.highlightable ? highlightStyleOf({ ...card, highlight }) : undefined;
  const style: CSSProperties = {
    transform: CSS.Transform.toString(unscaled(transform, dragScale)),
    transition,
    ...(color ? ({ "--card-accent": accentCss(color) } as CSSProperties) : {}),
    ...(highlight ? ({ "--card-highlight": accentCss(highlight) } as CSSProperties) : {}),
  };
  // A custom colour can leave the theme's text unreadable; `data-ink` swaps
  // the card to white or black text when it does (see CardItem.module.css).
  const theme = useResolvedTheme();
  const ink = inkOf({ kind: card.kind, color }, listColor, theme);

  return (
    <article
      ref={setNodeRef}
      style={style}
      className={`${styles.card} ${card.kind ? styles[card.kind] : ""} ${isDragging ? styles.dragging : ""} ${isSelected ? styles.selected : ""}`}
      data-card-id={cardId}
      data-ink={ink === "default" ? undefined : ink}
      // Reserves the left number strip (see CardItem.module.css).
      data-numbered={number !== null ? "" : undefined}
      // Styles the number (see CardItem.module.css's emphasis rules).
      data-number-emphasis={card.numberEmphasis}
      data-highlight={highlightStyle}
      data-cut={cardLooksCut(card, listCut) ? "" : undefined}
      onContextMenu={handleCardContextMenu}
      {...attributes}
      {...listeners}
    >
      <p className={styles.title} data-card-title>
        {number !== null && (
          <span className={styles.number}>
            <span className={styles.numberText}>{formatNumber(number, numberFormat)}</span>
          </span>
        )}
        {hasChecks && spec.checkable && (
          <CheckCircle mark={card.check} onCycle={() => setCardCheck(cardId, nextCheck(card.check))} />
        )}
        {card.status && <StatusBadge status={card.status} />}
        <InlineEditable
          value={card.title}
          fmt={card.titleFmt}
          styled
          onCommit={(title, fmt) => renameCard(cardId, title, fmt)}
          ariaLabel="Card title"
          allowEmpty
          selectionActions={spec.hasThots ? thotsMoveActions : undefined}
          linkify
        />
        {card.url && <LinkIcon url={card.url} />}
      </p>
      {showsThots && (
        <div className={styles.descriptionRow}>
          <button
            type="button"
            className={styles.descriptionToggle}
            onClick={() => setIsDescriptionOpen(false)}
            aria-expanded={isDescriptionOpen}
          >
            ▾ {thotsLabel(thotsSlot, singleThots)}
          </button>
          {!singleThots && (
            <button
              type="button"
              className={styles.descriptionFlip}
              onClick={flipThotsSlot}
              aria-label="Switch between pregame and postgame thots"
            >
              ⇄
            </button>
          )}
        </div>
      )}
      {showsThots &&
        (thotsSlot === "pregame" ? (
          <div className={styles.description} key="pregame">
            <InlineEditable
              value={card.description ?? ""}
              onCommit={(description) => setCardDescription(cardId, description || undefined)}
              ariaLabel={singleThots ? "Thots" : "Pregame thots"}
              placeholder={`Add your ${thotsLabel("pregame", singleThots)}…`}
              multiline
              linkify
            />
          </div>
        ) : (
          <div className={styles.description} key="postgame">
            <InlineEditable
              value={card.postgameDescription ?? ""}
              onCommit={(description) =>
                setCardPostgameDescription(cardId, description || undefined)
              }
              ariaLabel="Postgame thots"
              placeholder="Add your postgame thots…"
              multiline
              linkify
            />
          </div>
        ))}
      {/* The card's buttons float over its top right corner and take no room
          from the title (BD-3). One group, so one rule shows and hides them
          and one marker keeps them out of a copied image. Each button's name
          is also its tooltip (`data-tip`, drawn by CSS so it shows at once),
          and delete stands apart at the end (BD-4). */}
      <div className={styles.actions} data-card-actions data-capture-exclude="true">
        {spec.hasThots && (
          <button
            type="button"
            className={styles.actionButton}
            data-control="thots"
            onClick={() => setIsDescriptionOpen((open) => !open)}
            data-thots-toggle
            aria-label={thotsToggleLabel}
            data-tip={thotsToggleLabel}
            aria-expanded={isDescriptionOpen}
          >
            <StickyNote aria-hidden="true" />
          </button>
        )}
        <button
          ref={customizeTriggerRef}
          type="button"
          className={styles.actionButton}
          data-control="customise"
          onClick={() => setIsCustomizeOpen((open) => !open)}
          aria-label={ACTION_LABELS.customise}
          data-tip={ACTION_LABELS.customise}
        >
          <Palette aria-hidden="true" />
        </button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className={styles.actionButton}
              data-control="move"
              aria-label={ACTION_LABELS.move}
              data-tip={ACTION_LABELS.move}
            >
              <CornerUpRight aria-hidden="true" />
            </button>
          </DropdownMenuTrigger>
          <CardTransferContent cardId={cardId} listId={listId} />
        </DropdownMenu>
        <span className={styles.actionGap} aria-hidden="true" />
        <button
          type="button"
          className={styles.actionButton}
          data-control="delete"
          onClick={() => guardTrash("card", () => deleteCard(listId, cardId))}
          aria-label={ACTION_LABELS.delete}
          data-tip={ACTION_LABELS.delete}
        >
          <Trash2 aria-hidden="true" />
        </button>
      </div>

      {isCustomizeOpen && (
        <CustomizePanel
          anchorRef={customizeTriggerRef}
          color={card.color}
          onColorChange={(next) => setCardColor(cardId, next)}
          onColorPreview={setPreviewColor}
          kind={card.kind}
          onKindChange={(kind) => setCardKind(cardId, kind)}
          numberEmphasis={card.numberEmphasis}
          onNumberEmphasisChange={
            // `null` for a type that isn't numbered, and on a list that
            // hides its numbers -- either way there is nothing to style.
            number !== null
              ? (emphasis) => setCardsNumberEmphasis([cardId], emphasis)
              : undefined
          }
          highlight={card.highlight}
          onHighlightChange={spec.highlightable ? (next) => setCardsHighlight([cardId], next) : undefined}
          onHighlightPreview={setPreviewHighlight}
          highlightStyle={card.highlightStyle}
          onHighlightStyleChange={(style) => setCardsHighlightStyle([cardId], style)}
          onClose={() => setIsCustomizeOpen(false)}
        />
      )}
      {menuAt && (
        <SelectionMenu
          x={menuAt.x}
          y={menuAt.y}
          heading={card.title ? `Card “${card.title.length > 32 ? `${card.title.slice(0, 31)}…` : card.title}”` : "Card"}
          items={menuItems(menuAt).map((item) => ({ ...item, onPick: () => {
            setMenuAt(null);
            item.onPick();
          } }))}
          onDismiss={() => setMenuAt(null)}
        />
      )}
    </article>
  );
}

export const CardItem = memo(CardItemImpl);
