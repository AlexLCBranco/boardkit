import { useDroppable } from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  memo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";

import { Composer } from "../../components/Composer";
import { CustomizePanel } from "../../components/CustomizePanel";
import { Icon } from "../../components/Icon";
import { InlineEditable } from "../../components/InlineEditable";
import { LinkIcon } from "../../components/LinkIcon";
import { useBoardApi } from "../../store/boardContext";
import { openLinkPromptBelow, useLinkPromptStore } from "../../store/linkPromptStore";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../../components/ui/alert-dialog";
import {
  ContextMenu,
  ContextMenuCheckboxItem,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "../../components/ui/context-menu";
import { MAX_CARDS_PER_LIST, cardRoom } from "../../domain/limits";
import { LIST_TRASH_LIMIT } from "../../domain/trash";
import { accentCss } from "../../domain/colors";
import { formatNumber, needsWideGutter } from "../../domain/numberStyle";
import { listLooksCut } from "../../domain/status";
import { isSingleThots, nextColumnThotsMode, type ColumnThotsMode } from "../../domain/thots";
import type { ItemColor, ListId, NumberFormat } from "../../domain/types";
import {
  useAddCard,
  useCardCount,
  useCardIds,
  useCardNumbers,
  useClearClipboard,
  useClipboardCount,
  useIsFirstList,
  useIsNumberingContinued,
  useIsListCollapsed,
  useIsListFull,
  useDeleteList,
  useDuplicateList,
  useList,
  usePasteInto,
  useRenameList,
  useSetListColor,
  useSetListContinuesNumbering,
  useSetListIcon,
  useSetListWidths,
  useSetListNumberFormat,
  useSetListNumbersHidden,
  useSetListHasChecks,
  useSetListSingleThots,
} from "../../store/selectors";
import { LIST_WIDTH_MAX, LIST_WIDTH_MIN } from "../../styles/layout";
import { sortableTransition } from "../../styles/motion";
import { toggleListCollapsed } from "./animateCollapse";
import { boardScale } from "./boardScale";
import { CardItem } from "./CardItem";
import { unscaled, useDragScale } from "./DragContext";
import { copyAsImage } from "./copyAsImage";
import styles from "./ListColumn.module.css";
import { StatusBadge } from "./StatusBadge";
import { ListTransferItems } from "./TransferMenus";
import { useErasedDescription } from "../../store/trashWarningStore";
import { useWhiteboardMode } from "./whiteboardMode";
import { useCardFieldRequest } from "../../store/cardFieldStore";

interface ListColumnProps {
  readonly listId: ListId;
}

/**
 * One column.
 *
 * Like the card, it takes an id and reads its own slices. It subscribes to
 * its own list record, its array of card ids, and the count -- so renaming
 * or deleting a card in this list touches none of those, and this column
 * does not re-render for it.
 *
 * The scroll container lives here rather than on the board, so each column
 * scrolls independently. The add-card composer sits inside that same
 * scroller, after the cards, so it scrolls with them rather than pinning to
 * the bottom of the column. Once the list reaches its card limit
 * (`domain/limits.ts`) a short note takes the composer's place.
 *
 * The whole column is a sortable item -- `setNodeRef` and its transform sit
 * on the outer `<section>`, so the entire column (cards included) slides as
 * one piece when lists reorder. Only the `listeners` that actually start a
 * drag are spread on the header, per the milestone's call for the header to
 * be the drag handle: without that split, grabbing a card would also be a
 * valid pointer-down on the list's own draggable surface.
 */
function ListColumnImpl({ listId }: ListColumnProps) {
  const list = useList(listId);
  const boardApi = useBoardApi();
  const listCut = listLooksCut(list);
  const cardIds = useCardIds(listId);
  const cardCount = useCardCount(listId);
  const isFull = useIsListFull(listId);
  const renameList = useRenameList();
  const deleteList = useDeleteList();
  const duplicateList = useDuplicateList();
  const addCard = useAddCard();
  const clipboardCount = useClipboardCount();
  const pasteInto = usePasteInto();
  const clearClipboard = useClearClipboard();
  const setListColor = useSetListColor();
  const setListIcon = useSetListIcon();
  const setListWidths = useSetListWidths();
  const setListNumberFormat = useSetListNumberFormat();
  const setListNumbersHidden = useSetListNumbersHidden();
  const setListHasChecks = useSetListHasChecks();
  const setListSingleThots = useSetListSingleThots();
  const numbersHidden = list.numbersHidden === true;
  const cardNumbers = useCardNumbers(listId);
  const isFirstList = useIsFirstList(listId);
  // True when the list to the right continues from this one, so this list
  // opens (or sits inside) a numbering run and shows its range as well.
  const isNumberingContinued = useIsNumberingContinued(listId);
  const setListContinuesNumbering = useSetListContinuesNumbering();
  // Continuing only means anything with a list to the left. A leftmost list
  // that was set to continue keeps the flag (so moving it back restores the
  // link) but shows and behaves as if it weren't.
  const continuesNumbering = !isFirstList && list.continuesNumbering === true;
  const isCollapsed = useIsListCollapsed(listId);
  // Just made with "Add a list" + Enter: its card field opens at once.
  const cardFieldWanted = useCardFieldRequest((s) => s.listId === listId);
  // On the gauntlet whiteboard: slim "+", the count at the header's end.
  const whiteboard = useWhiteboardMode();
  const headerRef = useRef<HTMLElement>(null);

  // "⋯": the header's own right-click menu, opened under the button.
  function openListMenu(event: ReactMouseEvent<HTMLButtonElement>) {
    const at = event.currentTarget.getBoundingClientRect();
    headerRef.current?.dispatchEvent(
      new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2, clientX: at.left, clientY: at.bottom }),
    );
  }

  const [isCustomizeOpen, setIsCustomizeOpen] = useState(false);
  // A colour being tried in the customise panel's picker, shown before it is
  // saved. Local state, so previewing never touches the store or undo stack.
  const [previewColor, setPreviewColor] = useState<ItemColor | null>(null);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  // Read only while the dialog is open, so a closed column doesn't follow
  // every board change. The list delete already asks, so a full list trash
  // is warned about here rather than in a second dialog.
  const erasedByDelete = useErasedDescription(isDeleteConfirmOpen ? "list" : null);
  const [isResizing, setIsResizing] = useState(false);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "error">("idle");
  const customizeTriggerRef = useRef<HTMLButtonElement>(null);
  const columnRef = useRef<HTMLElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  // Drives every card's thots section at once: cycling hidden -> pregame ->
  // postgame -> hidden (just hidden <-> thots in a single-thots list). Ephemeral UI state, not persisted, same as a card's
  // own `isDescriptionOpen` -- it's just scoped to the whole list instead of
  // one card. Handed down as a prop, so every `CardItem` in this list
  // re-renders when it changes (the point of a bulk toggle) but nothing
  // outside this list is touched.
  const [columnThotsMode, setColumnThotsMode] = useState<ColumnThotsMode>("hidden");
  const singleThots = isSingleThots(list);

  const thotsLabel =
    nextColumnThotsMode(columnThotsMode, singleThots) === "hidden"
      ? "Hide thots on every card"
      : singleThots
        ? "Show thots on every card"
        : columnThotsMode === "hidden"
          ? "Show pregame thots on every card"
          : "Show postgame thots on every card";

  function cycleColumnThotsMode() {
    setColumnThotsMode((mode) => nextColumnThotsMode(mode, singleThots));
  }

  const dragScale = useDragScale();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: listId,
    data: { type: "list" },
    transition: sortableTransition,
  });

  const toggleCollapsed = () => toggleListCollapsed(listId);

  // Combines dnd-kit's own ref callback with the plain node ref the resize
  // handle needs to read/write the column's live width. Both want the same
  // DOM node; dnd-kit doesn't expose a way to also hand it a ref of ours.
  function setColumnRefs(node: HTMLElement | null) {
    setNodeRef(node);
    columnRef.current = node;
  }

  // Drag-resizes the column from its right edge, Excalidraw-style. Mutates
  // each affected DOM node's own style directly during the drag -- bypassing
  // React, the same trick dnd-kit uses for its own transforms (see
  // ARCHITECTURE.md) -- rather than pushing every pointer-move pixel through
  // the store: that would re-render every affected column every frame and,
  // worse, push one history entry per pixel. `setListWidths` is called
  // exactly once, on release, so undo sees the whole gesture as a single
  // step, even when it touched every list on the board.
  //
  // Two modifiers, both reaching every column via `getAllColumns` (a plain
  // DOM query rather than a registry of every column's ref, since every
  // column already carries `data-list-id` for other reasons):
  //  - Alt keeps each column's own size, offsetting all of them by the same
  //    pixel delta -- widths that were different stay different.
  //  - Shift makes every column track *this* column's live width instead of
  //    its own -- the way to get them all equal, since the fixed points
  //    (the columns' own starting widths) are exactly what Alt preserves.
  function handleResizeStart(event: ReactPointerEvent<HTMLDivElement>) {
    const column = columnRef.current;
    if (!column) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();

    const handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);

    const grabbedColumn = column;
    const matchThisColumn = event.shiftKey;
    const columns = event.altKey || matchThisColumn ? getAllColumns(grabbedColumn) : [grabbedColumn];
    const startX = event.clientX;
    // Screen pixels to the column's own (see boardScale; 1 in BoardKit).
    const scale = boardScale(grabbedColumn);
    const startWidths = new Map(columns.map((col) => [col, col.getBoundingClientRect().width / scale]));
    columns.forEach((col) => col.classList.add(styles.resizing));
    setIsResizing(true);

    function handlePointerMove(moveEvent: PointerEvent) {
      const dx = (moveEvent.clientX - startX) / scale;
      if (matchThisColumn) {
        const sharedWidth = clamp(
          startWidths.get(grabbedColumn)! + dx,
          LIST_WIDTH_MIN,
          LIST_WIDTH_MAX,
        );
        columns.forEach((col) => col.style.setProperty("--column-width", `${sharedWidth}px`));
        return;
      }
      columns.forEach((col) => {
        const nextWidth = clamp(startWidths.get(col)! + dx, LIST_WIDTH_MIN, LIST_WIDTH_MAX);
        col.style.setProperty("--column-width", `${nextWidth}px`);
      });
    }

    function handlePointerUp() {
      handle.removeEventListener("pointermove", handlePointerMove);
      handle.removeEventListener("pointerup", handlePointerUp);
      setIsResizing(false);
      columns.forEach((col) => col.classList.remove(styles.resizing));

      const updates: Record<ListId, number> = {};
      let changed = false;
      columns.forEach((col) => {
        const finalWidth = Math.round(col.getBoundingClientRect().width / scale);
        if (finalWidth !== Math.round(startWidths.get(col)!)) {
          changed = true;
        }
        updates[col.dataset.listId as ListId] = finalWidth;
      });
      if (changed) {
        setListWidths(updates);
      }
    }

    handle.addEventListener("pointermove", handlePointerMove);
    handle.addEventListener("pointerup", handlePointerUp);
  }

  // A double-click on the handle auto-fits the column to its widest card's
  // title, single-line -- the same "double-click a column border" gesture
  // spreadsheets use. Alt+double-click does it for every column on the
  // board in one step, each fit to its own cards (so they can still end up
  // different widths). Shift+double-click instead copies *this* column's
  // current width onto every other one, unmeasured -- the equal-widths case,
  // same division of labour as the drag above. With no cards to fit to, a
  // plain or Alt double-click falls back to clearing that column's override.
  function handleAutoFit(event: ReactMouseEvent<HTMLDivElement>) {
    const column = columnRef.current;

    if (event.shiftKey) {
      if (!column) {
        return;
      }
      const sharedWidth = Math.round(column.getBoundingClientRect().width / boardScale(column));
      const updates: Record<ListId, number> = {};
      for (const col of getAllColumns(column)) {
        updates[col.dataset.listId as ListId] = sharedWidth;
      }
      setListWidths(updates);
      return;
    }

    if (!event.altKey) {
      const scroller = scrollerRef.current;
      if (!column || !scroller) {
        return;
      }
      setListWidths({ [listId]: computeAutoFitWidth(column, scroller) ?? undefined });
      return;
    }

    const updates: Record<ListId, number | undefined> = {};
    for (const col of getAllColumns(column)) {
      const scroller = col.querySelector<HTMLElement>("[data-list-scroller]");
      if (!scroller) {
        continue;
      }
      updates[col.dataset.listId as ListId] = computeAutoFitWidth(col, scroller) ?? undefined;
    }
    setListWidths(updates);
  }

  // Rasterises the column at a high pixel density -- well beyond the
  // screen's own resolution -- so pasting into a tool like Excalidraw and
  // resizing there still has real pixels to sample down from, instead of
  // the soft, blocky result a normal screenshot gives once it's stretched.
  // Buttons and the resize handle (each tagged `data-capture-exclude`) are
  // left out, so the image is just the list's content.
  async function handleCopyImage() {
    const column = columnRef.current;
    if (!column) {
      return;
    }
    try {
      await copyAsImage(column, { pixelRatio: 4 });
      setCopyState("copied");
    } catch (error) {
      console.error("copy list as image failed", error);
      setCopyState("error");
    } finally {
      setTimeout(() => setCopyState("idle"), 1500);
    }
  }

  // `--list-accent` is set here, on the column itself, so it cascades as an
  // ordinary inherited custom property to every card inside -- one value,
  // read back in CardItem.module.css, rather than threading a colour prop
  // through the card tree.
  const color = previewColor ?? list.color;
  const accent = color ? accentCss(color) : undefined;
  const style: CSSProperties = {
    transform: CSS.Transform.toString(unscaled(transform, dragScale)),
    transition,
    ...(accent ? ({ "--list-accent": accent } as CSSProperties) : {}),
    ...(list.width ? ({ "--column-width": `${list.width}px` } as CSSProperties) : {}),
    // Cascades to every card's number strip, like `--list-accent` above.
    ...(needsWideGutter(list.numberFormat)
      ? ({ "--card-number-gutter": "var(--card-number-gutter-wide)" } as CSSProperties)
      : {}),
  };

  // The same menu on the header and on the collapsed strip, so folding a
  // list away never hides what can be done with it.
  const menuContent = (
    <ContextMenuContent
      // The link field takes the focus as the menu closes: not given back.
      onCloseAutoFocus={(event) => {
        if (useLinkPromptStore.getState().target) event.preventDefault();
      }}
    >
      <ContextMenuItem onSelect={toggleCollapsed}>
        {isCollapsed ? "Expand list" : "Collapse list"}
      </ContextMenuItem>
      <ContextMenuSeparator />
      <ContextMenuItem onSelect={() => openLinkPromptBelow({ kind: "list", listId }, headerRef.current)}>
        {list.url ? "Edit link…" : "Add link…"}
      </ContextMenuItem>
      {list.url && (
        <ContextMenuItem onSelect={() => boardApi.getState().setListUrl(listId, undefined)}>Remove link</ContextMenuItem>
      )}
      <ContextMenuSeparator />
      <ContextMenuItem onSelect={() => duplicateList(listId)}>Duplicate list</ContextMenuItem>
      <ContextMenuCheckboxItem
        checked={continuesNumbering}
        disabled={isFirstList}
        onCheckedChange={(checked) => setListContinuesNumbering(listId, checked)}
      >
        Continue numbering from previous list
      </ContextMenuCheckboxItem>
      <ContextMenuCheckboxItem
        checked={list.hasChecks === true}
        onCheckedChange={(checked) => setListHasChecks(listId, checked)}
      >
        Check circles on cards
      </ContextMenuCheckboxItem>
      <ContextMenuCheckboxItem
        checked={singleThots}
        onCheckedChange={(checked) => setListSingleThots(listId, checked)}
      >
        Just one thots box per card
      </ContextMenuCheckboxItem>
      <ListTransferItems listId={listId} />
      <ContextMenuSeparator />
      <ContextMenuItem variant="destructive" onSelect={() => setIsDeleteConfirmOpen(true)}>
        Delete list…
      </ContextMenuItem>
    </ContextMenuContent>
  );

  const deleteDialog = (
    <AlertDialog open={isDeleteConfirmOpen} onOpenChange={setIsDeleteConfirmOpen}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {list.title ? `"${list.title}"` : "this list"}?</AlertDialogTitle>
          <AlertDialogDescription>
            This moves the list, and its {cardCount} card{cardCount === 1 ? "" : "s"}, to the
            trash. You can restore it from there.
            {erasedByDelete && (
              <>
                {" "}
                The trash is full ({LIST_TRASH_LIMIT} lists), so this also permanently erases{" "}
                {erasedByDelete}.
              </>
            )}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={() => deleteList(listId)}>
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  // Collapsed: the same sortable <section> (so it still drags to reorder,
  // and keeps its accent tint), holding only the strip. Its cards are not
  // rendered at all -- they still count for numbering, which reads the
  // store, not the DOM.
  if (isCollapsed) {
    return (
      <section
        ref={setColumnRefs}
        style={style}
        className={`${styles.column} ${styles.collapsed} ${isDragging ? styles.dragging : ""} ${whiteboard ? styles.whiteboard : ""}`}
        data-list-id={listId}
        data-cut={listCut ? "" : undefined}
      >
        <CollapsedStrip
          listId={listId}
          isFull={isFull}
          onExpand={toggleCollapsed}
          handleProps={{ ...attributes, ...listeners }}
          menuContent={menuContent}
        />
        {deleteDialog}
      </section>
    );
  }

  return (
    <section
      ref={setColumnRefs}
      style={style}
      className={`${styles.column} ${isDragging ? styles.dragging : ""} ${isResizing ? styles.resizing : ""} ${whiteboard ? styles.whiteboard : ""}`}
      data-list-id={listId}
      data-cut={listCut ? "" : undefined}
    >
      {/* The menu wraps the header only, and its content portals out, so
          clicks inside it never bubble through the header's drag listeners. */}
      <ContextMenu>
        <ContextMenuTrigger asChild>
      <header
        ref={headerRef}
        className={styles.header}
        data-list-header
        data-customising={isCustomizeOpen ? "" : undefined}
        {...attributes}
        {...listeners}
      >
        {list.status && <StatusBadge status={list.status} />}
        {list.icon && <Icon name={list.icon} className={styles.headerIcon} />}
        <h2 className={styles.title}>
          <InlineEditable
            value={list.title}
            fmt={list.titleFmt}
            styled
            onCommit={(title, fmt) => renameList(listId, title, fmt)}
            ariaLabel="List title"
            allowEmpty
            linkify
          />
        </h2>
        {list.url && <LinkIcon url={list.url} className={styles.linkIcon} />}
        {!numbersHidden && (continuesNumbering || isNumberingContinued) ? (
          <span
            className={styles.count}
            title={`${cardCount} card${cardCount === 1 ? "" : "s"}, numbered ${
              continuesNumbering ? "on from the previous list" : "on into the next list"
            }`}
          >
            {numberRange(cardNumbers, list.numberFormat) ?? cardCount}
          </span>
        ) : (
          <span className={styles.count}>{cardCount}</span>
        )}
        {/* Only the title and the count always show: the controls below
            appear while the pointer is on the header (BD-6), in room they
            always keep, so nothing moves. Each has a fixed marker
            (`data-control`), for code that must find it whatever its text
            (the gauntlet whiteboard), and its name as a tooltip (`data-tip`,
            styles/tip.module.css). Delete is inside "⋯", never one click away. */}
        <button
          type="button"
          className={styles.collapseButton}
          onClick={toggleCollapsed}
          data-control="collapse"
          data-capture-exclude="true"
          aria-label="Collapse list"
          data-tip="Collapse list"
        >
          ‹
        </button>
        <button
          type="button"
          className={styles.thotsButton}
          onClick={cycleColumnThotsMode}
          data-control="thots"
          data-capture-exclude="true"
          aria-label={thotsLabel}
          data-tip={thotsLabel}
        >
          ▤
        </button>
        <button
          type="button"
          className={styles.copyButton}
          onClick={handleCopyImage}
          data-control="copy"
          data-capture-exclude="true"
          aria-label="Copy list as image"
          data-tip={copyState === "copied" ? "Copied" : copyState === "error" ? "Could not copy" : "Copy list as image"}
        >
          {copyState === "copied" ? "✓" : copyState === "error" ? "!" : "⧉"}
        </button>
        <button
          ref={customizeTriggerRef}
          type="button"
          className={styles.customizeButton}
          onClick={() => setIsCustomizeOpen((open) => !open)}
          data-control="customise"
          data-capture-exclude="true"
          aria-label="Customise list"
          data-tip="Customise list"
        >
          <span className={styles.customizeSwatch} style={accent ? { background: accent } : undefined} />
        </button>
        <button
          type="button"
          className={styles.menuButton}
          onClick={openListMenu}
          data-control="menu"
          data-capture-exclude="true"
          aria-label="List actions"
          data-tip="More: copy, move or delete this list"
        >
          ⋯
        </button>
      </header>
        </ContextMenuTrigger>
        {menuContent}
      </ContextMenu>

      {deleteDialog}

      {isCustomizeOpen && (
        <CustomizePanel
          anchorRef={customizeTriggerRef}
          color={list.color}
          icon={list.icon}
          onColorChange={(next) => setListColor(listId, next)}
          onColorPreview={setPreviewColor}
          onIconChange={(icon) => setListIcon(listId, icon)}
          numberFormat={list.numberFormat}
          onNumberFormatChange={(format) => setListNumberFormat(listId, format)}
          numbersHidden={numbersHidden}
          onNumbersHiddenChange={(hidden) => setListNumbersHidden(listId, hidden)}
          hasChecks={list.hasChecks === true}
          onHasChecksChange={(on) => setListHasChecks(listId, on)}
          singleThots={singleThots}
          onSingleThotsChange={(single) => setListSingleThots(listId, single)}
          continuesNumbering={continuesNumbering}
          onContinuesNumberingChange={
            isFirstList ? undefined : (continues) => setListContinuesNumbering(listId, continues)
          }
          onClose={() => setIsCustomizeOpen(false)}
        />
      )}

      <div className={styles.scroller} ref={scrollerRef} data-list-scroller>
        {cardIds.length > 0 ? (
          <SortableContext items={[...cardIds]} strategy={verticalListSortingStrategy}>
            <ul className={styles.cards}>
              {cardIds.map((cardId, index) => (
                <li key={cardId}>
                  <CardItem
                    cardId={cardId}
                    listId={listId}
                    thotsMode={columnThotsMode}
                    number={numbersHidden ? null : (cardNumbers[index] ?? null)}
                    numberFormat={list.numberFormat}
                    listCut={listCut}
                    hasChecks={list.hasChecks === true}
                    singleThots={singleThots}
                  />
                </li>
              ))}
            </ul>
          </SortableContext>
        ) : (
          <EmptyListDropZone listId={listId} />
        )}
        <div className={styles.composerSlot}>
          {clipboardCount > 0 && !isFull && (
            <div className={styles.pasteRow} data-capture-exclude="true">
              <button
                type="button"
                className={styles.pasteButton}
                onClick={() => pasteInto(listId)}
              >
                {pasteLabel(clipboardCount, cardRoom(cardIds))}
              </button>
              <button
                type="button"
                className={styles.pasteDismiss}
                onClick={clearClipboard}
                aria-label="Cancel paste"
                title="Cancel paste"
              >
                ×
              </button>
            </div>
          )}
          {isFull ? (
            <p className={styles.fullNote} data-capture-exclude="true">
              List is full · {MAX_CARDS_PER_LIST} cards max
            </p>
          ) : (
            <Composer
              label="Add a card"
              placeholder="Enter a title for this card…"
              onSubmit={(title) => addCard(listId, title)}
              adds="card"
              slim={whiteboard && cardIds.length > 0}
              openNow={cardFieldWanted}
              onOpenedNow={clearCardFieldRequest}
            />
          )}
        </div>
      </div>

      <div
        className={styles.resizeHandle}
        onPointerDown={handleResizeStart}
        onDoubleClick={handleAutoFit}
        data-capture-exclude="true"
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize list"
        title="Drag to resize, double-click to fit&#10;Alt: every list at once&#10;Shift: match every list to this one"
      />
    </section>
  );
}

export const ListColumn = memo(ListColumnImpl);

/** Done: the card field it asked for is open. */
function clearCardFieldRequest() {
  useCardFieldRequest.setState({ listId: null });
}

/**
 * The drop target an empty list needs. A list with cards already offers its
 * cards as collision targets for an incoming drag; an empty one has nothing
 * to hover over, so it needs its own droppable area or a card could never be
 * dropped into it.
 */
function EmptyListDropZone({ listId }: { readonly listId: ListId }) {
  const { setNodeRef, isOver } = useDroppable({
    id: `empty-list-drop:${listId}`,
    data: { type: "list-empty", listId },
  });

  return (
    <div
      ref={setNodeRef}
      className={`${styles.emptyDropZone} ${isOver ? styles.emptyDropZoneOver : ""}`}
    />
  );
}

/**
 * A collapsed list: a thin strip with the title written sideways, the card
 * count and the icon, on the column's own accent tint.
 *
 * It is three things at once, each with its own mechanism:
 *  - the list's drag handle -- dnd-kit's listeners, as on the header;
 *  - a click target that opens the list -- dnd-kit swallows the click that
 *    ends a drag, so dragging the strip never also expands it;
 *  - a drop target for cards, which land at the bottom. It is its own
 *    droppable, typed `list-collapsed`, so DragContext's collision filter
 *    treats it as a card target, not a list-reorder target.
 *
 * With no `menuContent` it renders bare, with its droppable switched off:
 * that is `ListOverlay`'s lifted copy, which keeps the strip look while a
 * collapsed list is dragged.
 */
export function CollapsedStrip({
  listId,
  isFull = false,
  onExpand,
  handleProps,
  menuContent,
}: {
  readonly listId: ListId;
  readonly isFull?: boolean;
  readonly onExpand?: () => void;
  readonly handleProps?: object;
  readonly menuContent?: ReactNode;
}) {
  const list = useList(listId);
  const cardCount = useCardCount(listId);
  const isPreview = menuContent === undefined;
  const { setNodeRef, isOver } = useDroppable({
    id: `collapsed-list-drop:${listId}`,
    data: { type: "list-collapsed", listId },
    disabled: isPreview,
  });
  const title = list.title || "Untitled list";

  const strip = (
    <div
      {...handleProps}
      ref={setNodeRef}
      className={styles.strip}
      data-list-header={isPreview ? undefined : ""}
      data-drop={isOver ? (isFull ? "refused" : "accepted") : undefined}
      onClick={onExpand}
      aria-label={`${title}, ${cardCount} card${cardCount === 1 ? "" : "s"}, collapsed`}
      title={isOver && isFull ? `List is full · ${MAX_CARDS_PER_LIST} cards max` : "Click to expand"}
    >
      <span className={styles.stripChevron} aria-hidden="true">
        ›
      </span>
      {list.icon && <Icon name={list.icon} className={styles.headerIcon} />}
      {list.status && <StatusBadge status={list.status} />}
      <span className={styles.count}>{cardCount}</span>
      <h2 className={styles.stripTitle}>{title}</h2>
    </div>
  );

  if (isPreview) {
    return strip;
  }
  // The trigger wraps the strip element itself (`asChild`), so Radix merges
  // its own pointer handlers with dnd-kit's rather than replacing them.
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{strip}</ContextMenuTrigger>
      {menuContent}
    </ContextMenu>
  );
}

/** The pill of a list in a numbering run: "5–7", or just "5" for a single numbered card.
    `null` when nothing in the list is numbered, so the pill falls back to
    the plain count. Numbers only ever go up, so the first and last non-null
    entries are the range. */
function numberRange(
  numbers: readonly (number | null)[],
  format: NumberFormat | undefined,
): string | null {
  const numbered = numbers.filter((number) => number !== null);
  if (numbered.length === 0) {
    return null;
  }
  const first = numbered[0];
  const last = numbered[numbered.length - 1];
  return first === last
    ? formatNumber(first, format)
    : `${formatNumber(first, format)}–${formatNumber(last, format)}`;
}

/** "Paste 3 cards", or "Paste 2 of 5 cards" when the list can only take part
    of the clipboard -- the paste says up front what it will leave out. */
function pasteLabel(count: number, room: number): string {
  const noun = count === 1 ? "card" : "cards";
  return room >= count ? `Paste ${count} ${noun}` : `Paste ${room} of ${count} ${noun}`;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** Every column currently on the board, in DOM order. A plain query rather
    than a ref registry: `data-list-id` already exists on each column
    (drag data, this same handle's own lookup), so an Alt-modified resize or
    auto-fit can reach every other column without any new plumbing between
    sibling `ListColumn` instances. */
function getAllColumns(from: HTMLElement | null): HTMLElement[] {
  // On the gauntlet whiteboard, only this board's columns.
  const scope = from?.closest("[data-boardkit-board]") ?? document;
  return Array.from(scope.querySelectorAll<HTMLElement>("[data-list-id]"));
}

/**
 * The width that fits every card's title on one line, spreadsheet-style --
 * or `null` with no cards to measure.
 *
 * Reads real layout rather than reimplementing it: each title (tagged
 * `data-card-title` in CardItem.tsx) is briefly forced to `width:
 * max-content`, which asks the browser for the width it would take with no
 * wrapping -- the one number that would otherwise mean duplicating the
 * title's font, padding and the number badge's width by hand, and then
 * having it drift out of sync with CardItem.module.css. The two loops (set,
 * then read) are split so every title is mutated before any is measured --
 * one forced layout for the batch, not one per card. The gap between a
 * title's own box and the column's outer edge (the card's padding and
 * border, the scroller's padding) is likewise read live via
 * `getComputedStyle` off one real card, rather than repeated as literals
 * that would need to be kept in step with ListColumn.module.css and
 * CardItem.module.css by hand.
 */
function computeAutoFitWidth(column: HTMLElement, scroller: HTMLElement): number | null {
  const titles = column.querySelectorAll<HTMLElement>("[data-card-title]");
  if (titles.length === 0) {
    return null;
  }

  const previousWidths = Array.from(titles, (title) => title.style.width);
  titles.forEach((title) => {
    title.style.width = "max-content";
  });
  let maxTitleWidth = 0;
  const scale = boardScale(column);
  titles.forEach((title) => {
    maxTitleWidth = Math.max(maxTitleWidth, title.getBoundingClientRect().width / scale);
  });
  titles.forEach((title, index) => {
    title.style.width = previousWidths[index];
  });

  const card = titles[0].closest<HTMLElement>("[data-card-id]");
  if (!card) {
    return null;
  }
  const cardStyle = getComputedStyle(card);
  const scrollerStyle = getComputedStyle(scroller);
  const columnStyle = getComputedStyle(column);
  const chrome =
    parseFloat(cardStyle.paddingLeft) +
    parseFloat(cardStyle.paddingRight) +
    parseFloat(cardStyle.borderLeftWidth) +
    parseFloat(cardStyle.borderRightWidth) +
    parseFloat(scrollerStyle.paddingLeft) +
    parseFloat(scrollerStyle.paddingRight) +
    parseFloat(columnStyle.borderLeftWidth) +
    parseFloat(columnStyle.borderRightWidth);

  return clamp(Math.ceil(maxTitleWidth + chrome), LIST_WIDTH_MIN, LIST_WIDTH_MAX);
}
