# Boardkit — Architecture

A high-performance visual board engine. Not a project-management tool.

## Layering

Dependencies point in one direction only. A layer may import from layers
below it, never from layers above.

```
app/          page shell, routing, providers
features/     board-specific UI (lists, cards, drag behaviour)
components/   generic, board-agnostic UI (buttons, popovers, inline edit)
store/        Zustand stores — the only stateful layer
domain/       pure TypeScript: types, ordering maths, invariants. No React.
styles/       design tokens + global reset
```

`domain/` is the part worth protecting. It has no React and no store import,
so ordering rules and move operations can be unit-tested as plain functions
and reused if the UI is ever replaced.

## State shape (normalised)

State is stored flat, not as a nested tree:

```ts
{
  lists: Record<ListId, List>,
  cards: Record<CardId, Card>,
  listOrder: ListId[],
  cardOrder: Record<ListId, CardId[]>,
}
```

Why not nest cards inside lists:

- Lookup by id is O(1) — a card component can subscribe to exactly its own
  card and re-render alone when it changes.
- A reorder mutates one small array of ids, not a deep object tree, so
  React's reference equality checks stay cheap.
- Moving a card between lists is two array splices, not a deep clone.

## Rendering and performance

- Components subscribe to the narrowest possible slice of the store. A card
  reads `cards[id]`; the list reads `cardOrder[listId]`. Editing one card's
  title must not re-render its siblings.
- Drag transforms are applied as `transform`/`opacity` only, so the browser
  can composite them on the GPU without layout or paint.
- Virtualisation of long lists is deferred until it is measurably needed, but
  the list component keeps a single scroll container so it can be dropped in
  without restructuring.

## Build history

The project's first version was built as nine numbered milestones. That
roadmap is retired — it was scaffolding for getting to a working base, and
[PLAN.md](./PLAN.md) is now a live work queue instead. The numbering below is
kept as the historical record of what was built, in what order, and why.

1. **Foundation** — build tooling, layering, design tokens, empty board shell.
2. **Domain model + store** — entities, normalised store, static seed data
   rendering as real lists and cards.
3. **Mutations** — add, rename and delete lists and cards; instant inline
   editing. *(Complete: `InlineEditable` and `Composer` live in
   `components/`, board-agnostic; store actions each copy only the slice
   they touch, so a rename never re-renders an unrelated list or card.)*
4. **Drag within a list** — dnd-kit sortable, drag overlay, reorder cards.
   *(Complete: `DragContext.tsx` owns the one `DndContext`, its sensors and
   `closestCenter` collision detection; `domain/ordering.ts` holds the pure
   `moveWithinList` splice, unit-testable with no dnd-kit import; the store
   action is a thin wrapper over it. Each card is a `useSortable` item inside
   its list's `SortableContext`; the original stays in place at reduced
   opacity as a placeholder while a `DragOverlay` copy tracks the pointer.
   Cross-list drops are recognised — via `listId` carried in each sortable
   item's `data` — and deliberately ignored, since that is milestone 5.)*
5. **Drag across lists and drag lists themselves.** *(Complete: one
   `DndContext` still, but every draggable and droppable now carries a
   `{ type }` tag in its `data` -- `"card"`, `"list"`, or `"list-empty"` for
   an empty list's drop target -- and a custom `collisionDetection` wrapper
   filters candidates by that tag before running `closestCenter`, so a card
   drag can never resolve onto a list-reorder target or vice versa. A card
   is moved into a different list eagerly, in `onDragOver`, via the new
   `moveBetweenLists`; reordering within the list it is already in stays
   commit-on-drop via `moveWithinList`, unchanged from milestone 4, since
   dnd-kit's sortable preview already renders that live. Lists reorder the
   same way milestone 4's cards did -- `moveList` plus a `SortableContext` over
   `listOrder` -- with the column's `<header>` as the sole drag handle via
   split `listeners`/`setNodeRef`, so grabbing a card never grabs its list.
   dnd-kit's default auto-scroll needed no extra code.)*
6. **Motion and performance pass.** *(Complete: `src/styles/motion.ts` mirrors
   the duration/easing tokens as plain JS values for the one place a CSS
   custom property can't reach -- dnd-kit's `useSortable({ transition })`
   option -- and both `CardItem` and `ListColumn` now pass it, so every
   sortable item settles with a slight `ease-spring` overshoot instead of
   dnd-kit's unstyled default. The `DragOverlay` copy plays a one-shot
   `ease-out` lift-off animation on mount, deliberately not sharing the
   spring -- a pickup shouldn't overshoot, only a landing should. The
   `Composer`'s expansion is a fade-and-rise entrance rather than a height
   animation, since its final size is already correct the instant it
   mounts. `CardItem` and `ListColumn` were already `memo`-wrapped with
   narrow selectors from milestone 2 onward, so this milestone measured
   rather than changed that: see `PERFORMANCE.md` for the 1,000-card
   baseline and the reasoning for deferring virtualisation.)*
7. **Customisation.** *(Complete: `List` and `Card` each gained optional
   `color`/`icon` fields, drawn from the closed `PALETTE_COLORS`/`ICON_KEYS`
   sets in `domain/types.ts` rather than free-form values. A list's colour is
   set as a `--list-accent` custom property on the column element, which
   ordinary CSS inheritance carries down to every card inside; a card's own
   `--card-accent` overrides it when set. `components/Popover.tsx` is a
   generic, board-agnostic portal-based popover (portalled to
   `document.body` so it escapes the column's own scroll clipping);
   `ColorSwatchPicker` and `IconPicker` build on it, and `CustomizePanel`
   combines the two for both `ListColumn` and `CardItem` to open. Icons are
   one inline `<symbol>` sprite (`IconSprite`, mounted once in `main.tsx`)
   referenced via `<use>`, not an icon library -- the set is fixed and
   small. Numbering was a board setting, off/per-list/continuous, computed
   rather than stored. Two parts of this milestone were later revised in
   milestone 9, below: how a card's colour renders, and whether numbering
   is a choice at all -- kept here as what milestone 7 actually built, not
   silently rewritten.)*
8. **Persistence and undo/redo.** *(Complete: `domain/persistence.ts` defines
   the versioned `PersistedBoardV1` shape and validates/migrates it back into
   a `BoardState`, returning `null` for anything unreadable rather than
   throwing; `store/persistBoard.ts` is the only place that touches
   `localStorage`, reading it once at store creation and writing it back
   debounced (400ms) through a subscriber outside the component tree.
   Undo/redo reuses a fact the store already had: every action's `set` call
   already returns a *patch* -- only the slices it touched, with every other
   slice at its old reference, per the normalisation rule above. `domain/
   history.ts`'s `pushEntry` captures the same slices' prior values as
   `before` at zero extra cost (they're the references already sitting in
   state) and stores `{ before, after }` on a bounded stack, so undo/redo
   needed no per-action-type inverse logic, no snapshot of the whole board,
   and no import of anything beyond `BoardState`. `boardStore.ts`'s
   `withHistory` wraps every mutating action in this; `undo`/`redo`
   themselves bypass it, applying a stored patch directly, or undoing would
   recursively push a fresh "undo of the undo" entry. The `history` field
   lives on the store but outside `BoardState`, and is excluded from both the
   persistence subscriber's change check and the serialized payload -- it is
   a live-session convenience, not saved content, so a reload starts with a
   clean stack on top of the restored board. Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z
   are entries in the shortcut registry (`features/shortcuts/registry.ts`),
   which steps aside when the event target is a text field or `contenteditable` so a card or list title still
   being typed keeps the browser's native field-level undo instead of the
   board's.)*
9. **shadcn/ui, card rework, and multi-board support.** A run of explicit
   requests grouped into one milestone rather than one feature. *(Complete.)*
   - *shadcn/ui:* Tailwind CSS v4 and all 62 shadcn/ui components
     (Radix-based) now live in `src/components/ui/`, for future non-board UI
     (cut in v0.0.112 to the 12 in use: alert-dialog, button, command,
     context-menu, dialog, dropdown-menu, input, input-group, kbd, slider,
     sonner, textarea; add others back with the shadcn CLI when needed)
     — the board engine itself still hand-writes CSS Modules against
     `tokens.css`, unchanged. `global.css`'s `@theme inline` block maps
     every shadcn semantic colour to an existing `tokens.css` variable
     rather than the CLI's scaffolded second palette, which was deleted;
     `--radius-sm/md/lg` stay owned by `tokens.css` too, since unlayered
     rules cascade over Tailwind's and shadcn's `@theme` output regardless
     of source order. No shadcn variable name was allowed to collide with
     an existing `tokens.css` one -- `--accent` in particular means
     different things in each system (our brand blue vs. shadcn's
     hover-surface colour), so the bridge keeps them distinct.
   - *Card colour:* `CardItem.module.css`'s `.card` now tints its whole
     background -- `linear-gradient(var(--card-tint), var(--card-tint))`
     layered over the opaque `--surface-raised` base, where `--card-tint` is
     `color-mix(in oklab, var(--card-accent, var(--list-accent, transparent))
     45%, transparent)` -- rather than the milestone 7 left border. The
     layering (a translucent overlay, not a mix into the base colour
     directly) matters because `--list-accent` is *always* defined, even to
     `transparent`, on the column element (so `var(--list-accent)` never
     needs a fallback elsewhere); mixing that straight into the background
     would have shaved visible alpha off every uncoloured card. 45% is the
     strongest wash that still clears WCAG AA (4.5:1) text contrast for
     every palette colour, yellow (the brightest) included.
   - *Card content:* `Card` carries `description` and `postgameDescription`
     -- "pregame thots" / "postgame thots" in the UI -- each edited in place
     on the card via `InlineEditable`'s new `multiline` mode, not through
     `CustomizePanel`. A ⇄ button on the card flips which one is showing;
     both are collapsed by default so neither inflates card height until
     opened. `InlineEditable`'s multiline mode differs from its original
     (title-only) behaviour in three ways: Enter inserts a newline instead
     of committing, an empty commit is allowed (that's how a field is
     cleared) instead of being rejected, and the textarea does not
     select-all on open -- it places the caret at the end instead, since
     select-all on a paragraph turns the next keystroke into a full replace
     rather than a continuation.
   - *Cards lost their icon:* `Card.icon` and `setCardIcon` are deleted;
     `CustomizePanel`'s Icon section is now conditional on `onIconChange`
     being passed, so `CardItem` (which stopped passing it) simply gets a
     Colour-only popover while `ListColumn` is unaffected.
   - *Numbering, simplified:* `NumberingScope` and `BoardSettings` are
     deleted from `domain/types.ts`. `computeCardNumber` no longer takes a
     scope -- every card is numbered within its own list, unconditionally.
   - *Multiple boards:* a board's own content (`BoardState`) is now one of
     several, tracked by a separate, much smaller registry document
     (`BoardId` + `BoardSummary[]` + which one is active) persisted at its
     own `localStorage` key, independent of any board's content key. The
     store gained `boardId`/`boards` fields and `createBoard`/`switchBoard`/
     `renameBoard` actions, none routed through `withHistory` -- switching
     boards is not an undoable edit, and each resets the undo stack, since
     history was already excluded from persistence and switching context
     entirely makes an inherited stack meaningless. `BoardSwitcher.tsx`
     (the board name via `InlineEditable`, a shadcn `DropdownMenu` to switch
     or create) replaces the page header's old static title. A
     pre-multi-board install's single board migrates into the registry as
     board one on first load, written immediately (not through the normal
     400ms debounce) so the id minted for it is stable across a reload
     before any edit would otherwise trigger a save.
   - *Drag-overlay parity:* the `DragOverlay` copy (milestone 4) had never
     been updated for colour or the thots label, so picking up a card
     visibly stripped both. It now receives the dragged card's `listId` (via
     `activeDrag`) and sets `--card-accent`/`--list-accent` itself, since the
     overlay is portalled outside the list's DOM subtree and can't inherit
     `--list-accent` by CSS cascade the way the real card does.

## Since milestone 9

Un-numbered, smaller changes landed after the milestone-9 grouping above.

- **Card trash.** `deleteCard` no longer erases a card -- it moves the card's
  id out of `cardOrder` and into a new `trash: TrashEntry[]` on `BoardState`
  (`domain/trash.ts`), where `TrashEntry` is `{ cardId, listId, deletedAt }`.
  The card's own record stays in `cards`, untouched, so restoring
  (`restoreCard`) is just re-inserting the id into `cardOrder[listId]` -- no
  reconstruction. The entry also records `prevCardId` / `nextCardId`, the
  card's neighbours when it was deleted, and the restore puts it back after
  the first (else before the second) if still in that list, at the end
  otherwise. Neighbours rather than an index, so the card returns to the
  same company even after the list was reordered; optional, so older entries
  (and ones Linkkit wrote before it recorded them) just go to the end. `trash` is capped at `TRASH_LIMIT` (now 200, see
  "Trash caps and the full-trash warning" below); past that the oldest entry
  is forgotten for real, `cards` record included. Both
  `deleteCard` and `restoreCard` go through the existing `withHistory` wrapper
  unchanged, so Ctrl+Z already covered this for free -- the only genuinely new
  code is the trash itself and the panel that shows it. `TrashPanel.tsx` is a
  small, deliberately unobtrusive icon button in the header (opens a shadcn
  `Dialog`) -- supporting chrome, not the board engine, so it's Tailwind +
  shadcn/ui like the rest of the app's chrome rather than a CSS Module.
- **List trash.** Deleting a *list* moves it, as a whole, into a second,
  independent trash -- `trashedLists: TrashedListEntry[]` on `BoardState`,
  where `TrashedListEntry` is just `{ listId, deletedAt }`. Unlike a trashed
  card, a trashed list's own `lists` record, its `cardOrder` entry and every
  card in it are all left completely alone -- the only thing that changes is
  `listOrder` losing the id -- so `restoreList` needs no reconstruction
  either, and a restored list brings its cards back with zero extra
  bookkeeping. This superseded an earlier version of list-delete that
  cascaded each card into the *card* trash individually, restore disabled
  since the list was a hard delete; that approach is gone now that the list
  itself is soft-deletable and can carry its cards back whole. Capped
  separately at `LIST_TRASH_LIMIT` (now 30, lower than the card trash's 200,
  since one list can carry many cards with it), evicting the oldest for
  real -- list, `cardOrder` entry and cards together -- via a shared
  `forgetList` helper in `domain/trash.ts`. A card trashed individually
  (via its own × button) while its list is still on the board is unaffected
  by any of this; `restoreCardFromTrash` now checks `listOrder.includes`
  rather than mere existence in `lists`, since a list's record can exist
  while the list itself sits in the list trash -- restoring such a card is
  correctly disabled until the list itself is restored (or forgotten, if
  neither ever happens, since the card then sits in the card trash pointing
  at a list that may later vanish for good with no cross-references to
  clean up). `TrashPanel.tsx` renders both trashes as two sections --
  "Lists" and "Cards" -- in the one dialog, with one "Empty trash" that
  clears both. `domain/persistence.ts`'s `deserializeBoard` defaults a
  missing `trash` or `trashedLists` to `[]` for boards saved before either
  shipped, rather than bumping `SCHEMA_VERSION` over two additive, optional
  fields.
- **Per-list width, drag-resized from the column's own edge.** `List.width`
  (`domain/types.ts`) is a plain pixel number, not a closed set like colour
  and icon -- a continuous value has no natural vocabulary to snap to.
  `undefined` means the default `--list-width` from `tokens.css`.
  `ListColumn.module.css`'s `.column` reads `width: var(--column-width,
  var(--list-width))`; a width-set list gets `--column-width` written
  directly on the element (same pattern as `--list-accent`). The interaction
  is a thin `.resizeHandle` straddling the column's right border
  (`role="separator"`), grabbed with the Pointer Events API rather than
  dnd-kit -- it's a different gesture (resize, not reorder) on a different
  element (the column edge, not the header dnd-kit's sensors are bound to),
  so the two never contend for the same pointer-down. During the drag, the
  handle mutates `--column-width` on the DOM node directly (`ListColumn.tsx`)
  -- the same "outside React's render cycle" trick dnd-kit itself uses for
  its transforms -- rather than pushing every pixel through the store; a
  live per-pixel store write would both re-render the column every frame and
  push one history entry per pixel. `setListWidths` (plural -- see below)
  commits exactly once, on pointer-up, so a resize is one undo step. Bounds
  (`--list-width-min/max`
  in `tokens.css`, mirrored as plain numbers in the new `styles/layout.ts`
  since the clamp runs in JS against a `clientX` delta) keep a resize from
  producing a column the card layout wasn't built for.
  A double-click on the handle auto-fits instead of resetting -- spreadsheet
  behaviour, and what was actually being asked for once the drag handle
  itself landed: `computeAutoFitWidth` (`ListColumn.tsx`) forces every card
  title (tagged `data-card-title` in `CardItem.tsx`) to `width: max-content`
  in one batched pass (set on all, then read on all, so the batch costs one
  forced layout rather than one per card), takes the widest, and adds the
  card/scroller/column chrome around it -- read live via `getComputedStyle`
  off one real card rather than reimplemented as literals that would drift
  out of sync with `CardItem.module.css` and `ListColumn.module.css`. With no
  cards to measure, it falls back to clearing `width` (the pre-auto-fit
  behaviour, kept as the empty-list case). `ListOverlay` in
  `DragContext.tsx` sets `--column-width` explicitly for the same reason
  `CardOverlay` already did for `--list-accent`: dnd-kit portals the drag
  overlay to the document root, outside the column's DOM subtree, so neither
  property reaches it by cascade. This replaced an initial three-preset
  `WidthPicker` in `CustomizePanel` (normal/wide/wider buttons) once it
  became clear direct manipulation was the actual ask -- a menu adds a step
  a drag handle doesn't need.
- **Alt and Shift apply a resize or auto-fit to every list at once, two
  different ways.** Holding either while dragging or double-clicking any
  column's resize handle (`ListColumn.tsx`) reaches every column via
  `getAllColumns` -- a plain `document.querySelectorAll("[data-list-id]")`
  rather than a ref registry threaded between sibling `ListColumn`
  instances, since every column already carries that attribute for other
  reasons -- but the two modifiers disagree about what "every column" should
  end up at:
  - **Alt** keeps each column's own size as the baseline: a drag offsets
    every column by the same pixel delta (so columns that started at
    different widths stay different, just all wider or narrower), and a
    double-click auto-fits each to its own cards independently (so they can
    still land on different widths, each tight to its own content).
  - **Shift** makes every column match the *grabbed* column's width exactly,
    unmeasured -- a drag sets every column's `--column-width` to the same
    live value tracking the pointer (not each column's own start plus delta,
    the one thing that would keep them apart), and a double-click just
    copies that column's current rendered width onto every other one. This
    is the "make them all the same size" case, and it needed its own branch
    precisely because Alt's per-column-relative math can't produce it.

  `setListWidths` (plural) on the store applies every affected list's new
  width in one `lists` patch, so a modified gesture touching ten columns is
  still one undo step, matching the single-column case (a one-entry update
  when neither modifier is held). It's the only list-width action now -- an
  earlier, singular `setListWidth` was folded into it once every call site
  needed the plural form anyway.
- **Board zoom.** `ZoomControls.tsx` is the Excalidraw-style `[- 100% +]`
  pill in the toolbar; `BoardCanvas.tsx` owns the zoom level as local
  `useState` (view state, not board data -- it doesn't belong in the
  normalised store or in undo history) and applies it as `transform:
  scale()` on `.rail`, the same node the lists lay out in. This is safe
  with dnd-kit for a reason worth writing down: collision detection and the
  `DragOverlay` both read real `getBoundingClientRect()` values, which
  already reflect the ancestor's CSS transform, and the overlay itself is
  portalled to `document.body`, outside `.rail`, so it tracks the pointer
  in real screen pixels regardless of zoom. No dnd-kit modifier or
  coordinate correction was needed. Range is clamped 50%-200% in 10%-steps
  (`clampZoom` in `ZoomControls.tsx`); clicking the percentage resets to
  100%, matching Excalidraw.
- **Copy a list as an image.** `ListColumn.tsx`'s "Copy list as image"
  button rasterises the column with `html-to-image`'s `toBlob` at
  `pixelRatio: 4` and writes it straight to the clipboard via
  `navigator.clipboard.write`, for pasting into an external tool (the
  motivating case: dropping a list into Excalidraw as reference and
  resizing it there). The 4x oversampling is what keeps that resize from
  looking soft -- a plain 1x screenshot has no spare pixels to lose. Every
  button and the resize handle carry `data-capture-exclude="true"`, and
  `toBlob`'s `filter` option skips them, so the exported image is the
  list's content, not its own chrome. Per-card buttons need no such
  handling: they're already `opacity: 0` except on `:hover`, and the
  capture runs with the pointer over the list's header, not any card.
- **Copy the whole board as an image.** `CopyBoardButton.tsx` (toolbar,
  beside Shortcuts) captures the rail -- every list side by side -- through
  the same `copyAsImage` helper the list button uses (`copyAsImage.ts`), so
  the two share one capture path and one exclude rule. Differences: the
  rail is rendered at `zoom: 1` (via `toBlob`'s `style` override) so the
  image doesn't depend on the current zoom, the add-list composer is tagged
  `data-capture-exclude`, and `pixelRatio` drops below 4 for a very wide
  board to stay under the browser's ~16k-pixel canvas limit rather than
  produce a blank image.
- **Save the board as a PNG or PDF file.** `SaveBoardButton.tsx` (toolbar)
  opens a "Save to…" dialog whose two cards download the same full-rail
  capture as a file (`saveBoard.ts`). `copyAsImage.ts` was split so
  `renderToCanvas` is shared by copy and save; save adds an opaque
  `backgroundColor` (taken from the first opaque ancestor, since the rail is
  transparent and JPEG would render black) and uses `pixelRatio` 2 rather than
  4 -- a file is kept, not pasted. The PDF is one page holding one JPEG,
  written by hand in `imagePdf.ts` (five objects and an xref table) instead of
  adding a PDF library. It is a picture, not selectable text.
- **Duplicate list.** Reached by right-clicking a list's header, not a
  button: the header was out of room, and duplication is occasional. The
  pure `domain/duplicate.ts` copies the list and gives every card a fresh id
  (unlike `duplicateBoard`, cards cannot be shared between lists, since
  membership lives in `cardOrder`), inserting the copy right after the
  original. It returns a normal patch, so one duplication is one undo step.
  The `ContextMenu` wraps only the `<header>` and its content portals out,
  so menu clicks never bubble through the header's drag listeners.

- **A list holds at most 50 cards (v0.0.31).** Boardkit is many boards of
  short lists, so the ceiling is a product rule, not a performance
  workaround. It lives in `domain/limits.ts` (`MAX_CARDS_PER_LIST`,
  `isListFull`) because three separate actions can put a card into a list,
  and each one checks it there rather than trusting the UI: `addCard` and
  `moveCardBetweenLists` return the state unchanged, and
  `restoreCardFromTrash` returns `null` (the card stays in the trash).
  During a drag a full list opens no gap, and the card stays in its own list;
  `DragContext`'s drop handler only commits a reorder when the card it lands
  on is in the dragged card's own list, so a refused drop leaves no empty
  undo step. The UI side is a boolean selector (`useIsListFull`), which
  re-renders only when a list crosses the limit: the "Add a card" composer
  gives way to a short note, and the trash's restore button is disabled with
  a tooltip. Duplicating a list is exempt, since the copy is never bigger
  than the original. Boards saved before the limit that already hold more
  than 50 are not trimmed; they just can't grow.

- **Served under `/boardkit/` (v0.0.75).** Boardkit is mounted at
  `/boardkit` on a shared "gauntlet" site, whose own Vercel project proxies
  that path to this one. `vite.config.ts` sets `base: '/boardkit/'`, so every
  built asset URL starts with it (and the dev server redirects `/` there).
  The app's own address keeps working through `vercel.json`, which rewrites
  `/boardkit/...` back to the root of this deployment. There is no client
  routing, so no other path handling is needed.

- **Old addresses show a "moved" notice (v0.0.88).** `domain/address.ts`
  decides by exact hostname: `gauntlet-home.vercel.app` and local hosts run
  the app; anything else (the app's own Vercel address, preview URLs)
  renders `app/MovedNotice.tsx` instead, from `main.tsx`. It is a link, not
  a redirect, so it can never loop, and the target is always the home host.
  At an old address automatic backups, the image sweep and `?damage-test`
  are skipped, so nothing saved there is written over or cleared; the
  board store still loads, which is what lets "Export everything saved
  here" reuse the ordinary backup export.
- **Previews of the gauntlet site run the app (v0.0.95).** A preview
  deployment of the `gauntlet-home` project (`gauntlet-home-…-alexlcbrancos-projects.vercel.app`,
  `isPreviewAddress`) runs Boardkit, so a gauntlet change can be tried
  there before it goes live. Automatic folder backups are off there
  (`isAutoBackupSupported` is false, so the menu hides them and the picker
  can't open): a preview's test boards must never be written into the
  folder that backs up the real ones. Other preview URLs still get the notice.

- **Storage shared with other apps.** On the shared site every app shares one
  origin, so one `localStorage` and one set of IndexedDB databases. Every
  Boardkit `localStorage` key starts with `boardkit:` (including the theme,
  read before first paint in `index.html`) and the only IndexedDB database
  is `boardkit`. New keys must follow suit.

- **Starting fresh at a new address.** Storage is per origin, so the shared
  site starts empty. A first-ever run remembers its seeded board
  (`store/starterBoard.ts`: its id plus its saved text). While that is the
  only board, `StartFreshNotice` offers "Restore all boards from a backup
  folder…" (`features/board/restoreAll.ts`): the newest automatic-backup file
  in the picked folder is read and every board added through the same
  never-overwrite path as "Import boards…" (`addBoardsFromBackup`), pictures
  first. The starter is then deleted only if its saved text is unchanged,
  i.e. nobody touched it; otherwise it stays. A browser without the folder
  picker gets the same restore from a single backup file.

- **Trash caps and the full-trash warning.** The caps went from 20 cards /
  10 lists to 200 / 30, and the trash no longer forgets anything silently.
  `domain/trash.ts` gained `cardTrashOverflow` and `listTrashOverflow`:
  what one more delete would erase (the oldest entry), or `null` when there
  is room. Every delete path asks first -- `guardTrash(kind, run)` in
  `store/trashWarningStore.ts` runs the delete straight away when there is
  room and otherwise opens `TrashFullDialog`, which names the item and runs
  the delete only on confirm. The list delete already has a confirmation, so
  it adds the warning to that dialog instead of opening a second one. "Move
  to board" asks before copying, so cancelling leaves nothing half-done.
  `moveCardToTrash` / `moveListToTrash` still evict as before: they are
  only reached after the warning. The two caps are independent: a trashed
  list counts once against `LIST_TRASH_LIMIT`, and its cards stay in its
  own `cardOrder` entry, never in `trash`, so they don't count against
  `TRASH_LIMIT`. 30 full lists is up to 1,500 cards in storage, which is
  why the list cap stays lower.
- **Save failures are visible.** Every write of a board
  (`persistBoard.ts`) and of the board list (`persistRegistry.ts`)
  reports to `store/saveHealthStore.ts`, which keeps the keys whose latest
  write failed. `SaveFailedNotice` shows while that list isn't empty and
  goes away by itself once each key saves again -- per key, so a small
  write that still fits can't hide a big one that doesn't. Its actions:
  "Back up now" (`exportBackup`, which reads the open board from memory,
  so the file has the unsaved edits), "Empty trash…" (this board's card
  and list trash, after a confirmation; the emptying is itself a change,
  so its save is the retry) and "Try again". Each failed write leaves a
  retry behind (`report(key, ok, retry)`, the content it tried to store,
  kept outside the store's state), so "Try again" makes every failed write
  again -- a new, duplicated or imported board that isn't open included --
  and then writes the open board and the list as they are now. Two writes are not tracked, because nothing would ever retry
  them and they would hold the banner up for good: a transfer into another
  board (`saveOtherBoardNow`, whose failure now makes the transfer fail,
  so a move never trashes an original whose copy wasn't stored) and a
  board held for recovery (already covered by RecoveryNotice).
- **IndexedDB writes wait for the transaction.** `idb.ts` used to resolve
  a write on the request's success. A write over the storage quota is
  refused only when the transaction commits, after that, so `saveImage`
  reported success for a picture that was never stored and the background
  panel's error toast never showed. Writes now resolve on
  `transaction.oncomplete` and reject on abort. `restoreImages` (import,
  restore) now names the boards whose picture couldn't be stored instead
  of dropping it silently.
- **Missing boards are named.** A board the list names with nothing stored
  for it (its save failed and the tab closed before a retry) used to open
  as an empty board with no word. `openPersistedBoard` now reports it as
  damage with `status: "missing"`, so the recovery notice explains it and
  offers the same restores (nothing is held: there is no original to
  protect, so "Continue with an empty board" needs no confirmation).
  `MissingBoardsNotice` names such boards other than the open one as
  Boardkit starts. Within a session a failed save is not "missing":
  `persistBoard.ts` keeps each board whose latest save failed in an
  `unsaved` map, and every read (`openPersistedBoard`,
  `loadPersistedBoard`, `hasPersistedBoard`) looks there first, so
  switching to such a board, or backing it up, gets its real content. Any
  stored write of that board removes it from the map.
- **The saved board list names only stored boards.** `writeRegistry`
  writes just the boards whose content is in storage (`isBoardStored`),
  falling back to a stored board as the active one, and writes nothing at
  all while none is stored (the next visit then starts like a first one).
  It remembers the list it was asked for: `persistBoard.ts` announces
  every stored board (`onBoardStored`, a listener because the registry
  module imports the board module, not the other way round), and a board
  left out is added the moment its content stores -- after a retry or its
  next edit. In memory the board is listed and usable throughout. This
  closes the gap where a new board whose first save failed stayed in the
  saved list pointing at nothing; the missing-board notices still cover
  lists written before this, or content removed some other way.
- **Shared with Linkkit: board record version 2** (step 3a1 of the
  shared-store design in Linkkit's PROJECT.md, "The owner's queue" item
  4). On the gauntlet site Linkkit will read and write `boardkit:board:<id>`
  itself, so the record gained what that needs, and Boardkit learned to
  leave alone what it can't understand:
  - **`status` on lists and cards** (`ItemStatus`: keep / maybe / cut),
    kept through load and repair like any optional field; an unknown value
    is dropped silently. Nothing shows it yet. A card stores only its own
    decision; "looks cut because its list is cut" is to be worked out.
  - **`rev`**, beside `version`: `writeBoard` reads the stored record and
    writes `rev + 1`, so the count keeps rising whoever wrote last. Step
    3a2 builds on it: before a write, compare with the `rev` this tab last
    read, and take the other tab's version if it moved on.
  - **No migration.** A version 1 record reads as version 2 at `rev` 0 with
    no statuses; its next save writes version 2.
  - **A newer version is read-only, never "unreadable".** Before, a version
    this build didn't know was unreadable, and the recovery notice offered
    "Continue with an empty board", which would have saved over it.
    `readBoard` now returns `newer` with whatever the repair can make of the
    board; `openPersistedBoard` holds it (never written) with damage status
    `newer`, and `RecoveryNotice` says it was saved by a newer Boardkit and
    offers only "Reload". Edits are blocked in two places: the board rail
    is `inert` (no drags or editors start), and a zustand middleware in
    `boardStore.ts` (`readOnlyGuard`) drops every content change on that
    board, so shortcuts and undo can't slip through either; switching,
    creating or deleting boards still works. Other readers
    (`loadPersistedBoard`) get `null`, so backups carry the board's last
    backed-up version, transfers into it fail, and the image sweep deletes
    nothing. As a last line, `writeBoard` refuses to write over a stored
    newer record (a newer tab wrote it after this one opened it): that
    shows as a failed save, and a reload brings the newer version.
- **Two tabs stop overwriting each other** (step 3a2 of the same design).
  Each tab writes whole records, so before this the last save silently
  undid the other tab's changes.
  - **The merge is pure** (`domain/merge.ts`, tested). Three versions:
    `base` (the board as this tab last read or wrote it), `mine` (this
    tab now) and `theirs` (stored by the other tab). Result: theirs, with
    this tab's changes since `base` re-applied item by item. An item is a
    card or list (its fields *and* where it sits: list, position, trash)
    or the background; folded lists merge flag by flag, silently. Both
    tabs changed the same item: theirs stays and the item is named. Moves
    are found with a longest-common-run diff (`movedIds`), so only the card
    that moved counts as changed, not the ones it shifted, and are
    re-applied next to the same neighbour, not at an index. A list erased
    here that the other tab put a card into stays. The board list merges
    the same way (`mergeBoardLists`).
  - **Rev-checked writes** (`store/persistBoard.ts`). `synced` remembers,
    per board, the `rev` and content this tab last read or wrote. Every
    write first reads the stored `rev`; if it moved, it merges, writes the
    result at the stored `rev + 1`, and hands the merged board to the
    store (`onBoardMerged`). "Try again" retries go through the same
    function, so a retry never writes over another tab's save. A write
    whose content equals the stored record is skipped: otherwise taking in
    the other tab's save would write it straight back and wake that tab.
    The board list has no `rev`; it is compared whole
    (`store/persistRegistry.ts`), and a tab that only took in the other
    tab's list doesn't overwrite which board that tab opened last.
  - **`storage` events** (end of `store/boardStore.ts`). The browser fires
    them in every *other* tab of the address on each write. The open board
    is caught up at once (merged with whatever this tab hasn't saved yet);
    other boards are read fresh when opened, and an unsaved copy of one is
    merged as it opens. A board deleted in another tab is never written
    again by this one; if it was open, the newest board left opens.
  - **Applying it.** `shareUnchanged` keeps every object whose content
    didn't change, so a remote change to one card re-renders only that
    card. Taking in another tab's change keeps the undo history (since
    v0.0.86, see "Undo after another tab's change" below). During a card drag nothing is saved (preview moves
    aren't changes until the drop) and other tabs' saves wait for the drop.
    Store updates from a merge run in a microtask: a write can happen
    inside another store update (switching boards flushes the save).
  - **Messages** go through `store/syncNoticeStore.ts` to a toast
    (`features/board/SyncToasts.tsx`): "“Rent” was just changed in another
    tab, so that version was kept." / "“Week 3” was deleted in another tab."

- **Keep / maybe / cut badge** (v0.0.84, Linkkit's plan step 24). Shows
  the `status` that version 2 stores on lists and cards; Boardkit doesn't
  set one yet (owner's call: show only, statuses come from Linkkit).
  - **Looks cut is computed, never stored** (`domain/status.ts`), by
    Linkkit's definition: cut itself, or every way in looks cut. On a
    board every item has one way in, so it reduces to `listLooksCut(list)`
    and `cardLooksCut(card, listCut)`. `ListColumn` hands each card
    `listCut` as a boolean prop, so cutting a list re-renders its own cards
    and nothing else, and a card dragged to another list picks up that
    list's answer with no extra bookkeeping.
  - **The badge** (`features/board/StatusBadge.tsx`) uses Linkkit's labels
    and lucide icons, grey only so it never competes with the item's
    colours. It sits inline before the title (card, list header, collapsed
    strip) rather than straddling the corner as in Linkkit: a list's
    scroller would clip a corner badge.
  - **The fade** is `opacity` (`--cut-opacity`) plus a dashed edge, not a
    recolour, so the item's colours stay underneath and it costs no paint.
    A cut card returns to full on hover so its title and buttons are
    readable; a cut list fades only its title (its cards fade themselves).

- **Deleting a linked board names its map** (v0.0.85, Linkkit's plan step
  25). `store/linkedMap.ts` `findLinkedMap(boardId)` reads Linkkit's map
  list (`linkkit:registry`), then its deleted maps (`linkkit:trash:maps`),
  and each listed map's record for version 2 with `linkedBoard` equal to
  the board. Read only: Linkkit's keys are written by Linkkit alone (it
  already turns the map into an ordinary tree when the board is gone).
  Boardkit copies only the few fields it needs, not Linkkit's types, and
  anything unrecognised (no Linkkit, damaged, a newer format) means "no
  link", so the question stays as it was. In `store/`, not `domain/`,
  because it reads storage; the getter is a parameter so tests pass a
  plain object. Looked up when the menu item is chosen, not subscribed:
  it changes only when Linkkit writes, and the question only needs it
  then. A map in Linkkit's trash is named too ("restored there, it comes
  back as an ordinary tree"), and the question adds that the map's
  deleted boxes, which live in this board's trash, go with it.

- **Undo after another tab's change** (v0.0.86, Linkkit's plan step 27,
  the same rule as Linkkit's step 26). Before, taking in another tab's or
  Linkkit's save cleared undo: a step stores whole slices (`cards`,
  `cardOrder`, ...), so putting them back would quietly erase what came
  in. Now `domain/history.ts` undoes a step one of two ways:
  - **Fast path, unchanged:** if the board still holds the very slices
    the step left (reference equality, which `shareUnchanged` keeps
    true for untouched slices), its old slices go back as before.
  - **Merge path:** otherwise `mergeBoards` runs with base = the board
    as the step left it, mine = as it was before, theirs = the board now.
    Since v0.0.87 each entry keeps `board`, the whole board just before
    the step (slice references, nothing copied), so base and mine are real
    earlier boards. v0.0.86 rebuilt them from the step's slices plus
    today's others, mixing two moments: a card erased elsewhere looked
    erased in the base too, and undoing a move of it put back an id
    pointing at nothing. `domain/stress.test.ts` (random edits, merges,
    undo and redo; every board must load without repair) found it. That reuses the two-tab merge as-is,
    so "an item" means the same thing in both places (a card or list with
    its place, or the background), and only the step's own items go back.
    The result goes through `shareUnchanged` so only those re-render.
  - **A conflict refuses the step:** the patch is empty, and that step
    and every older one are dropped (undoing an older one past it could
    make a board that never existed); the redo stack is kept. A refused
    redo drops the redo stack instead. No per-item bookkeeping on each
    step: the merge works out what changed, which is why the history
    format didn't change.
  - **The message** (`refusedText` in `store/syncNoticeStore.ts`, shown
    by `SyncToasts`): "Can't undo further: “Rent” was changed in another
    tab." For a board linked to a Linkkit map (`findLinkedMap`, not in
    Linkkit's trash) it says "in Linkkit or another tab": Boardkit can't
    tell which wrote. Looked up only when a step is refused.
  - `moveBetweenLists` (`domain/ordering.ts`) also drops the card from
    the destination before inserting it (v0.0.87): a drag-over arriving
    before the card's list re-rendered names the list it already left,
    which would have put it in its new list twice.
  - Switching boards, a board deleted elsewhere and the read-only "newer
    Boardkit" case still clear undo: the history belongs to the board
    as this tab had it.

- **Check marks (v0.0.90).** A list can turn on check circles
  (`List.hasChecks`, in its customise panel or right-click menu); each
  normal card in it then shows a circle at the start of its title, and a
  click steps it empty -> green check -> red X -> empty
  (`nextCheck`, `domain/check.ts`), one undo step each. One cycling
  button rather than a menu, so marking a card stays a single click.
  The mark lives on the card (`Card.check`), and is hidden, never
  cleared, when the list turns checks off, the card moves to a list
  without them, or it becomes a divider or note (`checkable: false` in
  `cardKinds.ts`), so turning them back on brings every mark back.
  `CardItem` gets `hasChecks` as a boolean prop, so toggling a list
  re-renders only its own cards. Colours are `--check-green` /
  `--check-red` in tokens.css; the symbol for each is `CHECK_SYMBOLS` (a
  red mark is an X: v0.0.90 drew a red tick, which reads as "yes"). Not a checklist inside a card (out of
  scope): one mark per card, like a status.

- **Single thots (v0.0.92).** A list can give its cards one thots box
  instead of pregame + postgame (`List.singleThots`, "Thots" in its
  customise panel or right-click menu). The single box is the pregame
  field (`Card.description`), labelled just "thots", with no ⇄ flip;
  postgame text is kept, hidden (and skipped by search), so switching
  back brings it back. The list header's bulk ▤ cycle drops its postgame
  step. Labels and the cycle live in `domain/thots.ts`; `CardItem` gets
  `singleThots` as a boolean prop, like `hasChecks`, and keeps its own
  chosen slot so a switch back to double returns to it.

- **Move title text into thots (v0.0.93).** While a card title is being
  edited, right-clicking selected text opens a small menu at the pointer
  (`components/SelectionMenu.tsx`): "Move to thots" in a single-thots
  list, or numbered pregame / postgame choices in a double one, each
  hinting at what that box already holds ("empty" or its first line).
  1 / 2 pick from the keyboard; Esc goes back to editing with the text
  still selected. The text leaves the title and goes under the box's
  existing text, then that box opens. `InlineEditable` takes an opt-in
  `selectionActions` prop; picking one ends the edit *without* saving the
  draft and hands the action the draft plus the selection, so the store's
  `moveTitleTextToThots` writes title and box together as one undo step.
  The cut/append rules are pure functions in `domain/thots.ts`. A
  right-click with nothing selected still toggles the card's thots.

## Decisions

- **Vite + React + TypeScript.** Fast HMR matters when tuning drag feel.
- **Zustand over Context/Redux.** Context re-renders every consumer on any
  change, which is fatal for a board with hundreds of cards. Zustand gives
  per-selector subscriptions with almost no ceremony.
- **dnd-kit over react-beautiful-dnd.** Actively maintained, sensor-based
  (pointer, keyboard, touch), and applies drag transforms outside React's
  render cycle.
- **The board engine stays CSS Modules + CSS custom properties.** Drag
  choreography and runtime-customisable colours are the two hardest things
  to express in build-time utility classes; both are native to custom
  properties. This no longer rules Tailwind out project-wide (see below),
  only for the board itself.
- **Tailwind CSS v4 + shadcn/ui for everything else (milestone 9).** Added
  once there was non-board UI worth not hand-rolling (menus, dialogs, form
  controls). `tokens.css` stays the one source of visual truth: shadcn's
  semantic colours are bridged to it via `@theme inline` in `global.css`
  rather than living as a second, parallel palette.
- **A board's content and the board registry are two separate persisted
  documents (milestone 9).** Content can grow to hundreds of cards; the
  registry is always just an id and a name per board. Keeping them apart
  means listing boards for a switcher never has to load any board's
  content, and switching boards is a matter of pointing at a different
  content key, not restructuring one large document.
- **A card kept colour but lost the icon picker (milestone 9).** Colour was
  the customisation people actually reached for; the icon picker sat there
  unused. Lists keep both -- nothing suggested the same was true there.
- **Board rotation: duplicate, backup file, delete (v0.0.23–0.0.25).** Boards
  are made weekly and live only in one browser's `localStorage`, so three
  things were added around the multi-board registry:
  - *Duplicate* (`duplicateBoard`) copies the active board under a new id and
    shares the immutable `lists`/`cards` references rather than deep-cloning
    them; trash is not carried over. It writes the new board to storage
    itself, because the persistence subscriber only fires when a content
    slice changes reference and a straight copy changes almost none.
  - *Backup* is a third persisted document, `boardkit-backup` (`domain/
    persistence.ts`), meant for the user to keep rather than the app. Import
    is add-only: a board whose id already exists is skipped, so it never
    overwrites and re-importing the same file is idempotent. Each board goes
    through `deserializeBoard`; one bad board rejects the whole file, which
    costs nothing because import replaces nothing. Non-active boards are
    written straight to storage by `addBoards` for the same reason as above.
    `features/board/backup.ts` reads the active board from the live store,
    not storage, so a failed write cannot drop it from its own backup.
  - *Delete* removes only the active board and refuses to remove the last
    one. There is no board-level trash, so the UI confirms first and points
    at export. The switcher lists boards newest-first by reversing creation
    order at render time; nothing is stored for ordering.
- **New board from a board's layout (v0.0.32).** The switcher's "New board
  from these lists" makes a board with the current lists (title, colour,
  icon, width, order) and no cards, named through the same `NewBoardDialog`
  as "+ New board". The pure `layoutOnly` in `domain/duplicate.ts` builds it
  by walking `listOrder`, not `state.lists`: that record still holds trashed
  lists, which must not come along. List ids are reused, as `duplicateBoard`
  already does across boards. The `createBoardFromLayout` store action
  copies `duplicateBoard`'s bookkeeping -- `flushPersist()` first (the
  source may have an edit inside the 400ms save window), then immediate
  writes of the new board and registry, and `EMPTY_HISTORY`.
- **Move or copy to another board (v0.0.33).** A card has a "->" button in its
  hover row (a dropdown: Move/Copy to board > board > list); a list has the
  same two items in its header's right-click menu (Move/Copy to board >
  board). Only the active board is in the store, so `store/transferToBoard.ts`
  does the cross-board work on the target's saved JSON: `flushPersist()`
  (a board left <400ms ago may have edits pending), `loadPersistedBoard`,
  a pure function from `domain/transfer.ts` (`insertCardCopy`,
  `insertListCopy`; fresh ids via `copyCard`, now shared with
  `duplicateList`), then `savePersistedBoardNow`. A `null` load is
  never written over -- it returns an error the UI shows as a toast. A card
  copy into a full list (`isListFull`) is refused twice: the picker greys
  it out and `insertCardCopy` returns `null`. A *move* is copy-then-trash:
  the store's `sendCardToBoard`/`sendListToBoard` call the ordinary
  `deleteCard`/`deleteList` only if the copy succeeded, so Ctrl+Z affects
  just this board (undoing a move restores the original here and leaves the
  copy on the other board; there is no cross-board undo). Target list names
  are read when a submenu opens, not held in state. The menus are shadcn
  (supporting chrome); their content stops `keydown`/`pointerdown`/
  `contextmenu` bubbling, because React events cross the portal into the
  card's `<article>` where dnd-kit's key listeners and the right-click
  thots toggle live. `<Toaster />` is now mounted in `App.tsx`.
- **Backup reminder (v0.0.35).** Boards live only in one browser's
  `localStorage`, so the board menu now shows "Last backup: 9 days ago · Back
  up now", and the switcher's ▾ gets an orange dot when there has never been
  a backup or the last is over 7 days old. `lastBackupAt` is per browser, not
  per board, so it sits in its own zustand store (`store/backupStore.ts`)
  under its own `localStorage` key and is written by every successful export.
  The staleness and age-wording rules are pure functions in
  `domain/backupStatus.ts` (they take `now` as an argument); `useNow` in
  `hooks/` re-renders the text as time passes.
- **Automatic backup to a folder (v0.0.36).** Chrome/Edge only (File System
  Access API; the menu items are hidden elsewhere). "Automatic backup…"
  picks a folder; the handle is kept in IndexedDB through `store/idb.ts`, a
  small key-value module written to be reused (the backgrounds plan needs
  one). `features/board/autoBackup.ts` is the engine: it subscribes to the
  same board slices as persistence plus `boards`/`boardId`, waits 10s of
  quiet, then writes `boardkit-backup-YYYY-MM-DD-HHMM.json` in the exact
  "Export all boards…" format and deletes files beyond the newest 20 -- only
  after a successful write, and only files matching that name pattern. It
  skips a write whose boards equal the last one written, so switching boards
  does not burn rotation slots on duplicates. Status
  (`off | active | needs-permission | folder-error | unsupported`) lives in
  `backupStore`; after a browser restart the saved handle reports "prompt"
  until the user clicks "Resume backups" (`requestPermission` needs a click).
  `collectBoards()` no longer swaps an unreadable board for an empty one: it
  returns it in `unreadable`. Since v0.0.74 automatic backup holds only that
  board back: each new file carries its newest copy from an earlier backup
  (`lastBackedUpCopies`, with its picture), so rotation never pushes its
  last good copy out, and every other board is backed up as usual. A board
  in no backup yet is left out. The menu warning says which. Manual export
  leaves that board out of the file and toasts. Pure rules (staleness, age text, filename,
  rotation, dot) are in `domain/backupStatus.ts`.
  Tested (2026-10-16): `domain/backupStatus.test.ts` covers the pure rules;
  `features/board/autoBackup.test.ts` runs the real engine against an
  in-memory folder (a `FakeFolder` that writes only on `close()`, like the
  real API), with the board store, `collectBoards`, IndexedDB and `sonner`
  swapped for small stand-ins (Node has none of them) and fake timers for
  the quiet period. It checks the first write, the 10s quiet period, the
  skip when nothing changed, rotation, both failure statuses (and that a
  failure deletes nothing), "Resume backups", a restart, held-back boards
  and `findLatestBackupWith`. The real folder picker can't be scripted; the
  Linkkit repo's `npm run e2e` checks real files land in a browser (OPFS)
  folder.
- **Clickable links in thots (v0.0.37).** A web address in a pregame or
  postgame thot shows as a link when the thot is not being edited; editing
  still shows the raw text. Finding links is `domain/links.ts` (pure):
  `splitLinks` cuts a string into `text`/`link` segments (joining them gives
  the original back), `linkLabel` shortens the visible text. Every candidate
  goes through `new URL()` and only `http:`/`https:` survive, so
  `javascript:` and `data:` never become links; a trailing `.,;:!?` is left
  out, and a closing bracket only when it has no opener in the match.
  `InlineEditable` got an opt-in `linkify` prop (only the two thots pass it;
  titles do not, since a title click renames). When a value contains links
  its read-only view is a `div role="button"` rather than the usual
  `<button>`, because an `<a>` cannot be nested in a button; values without
  links render exactly as before. The link's click stops propagating, so it
  opens without entering edit mode, and the div ignores Enter/Space that
  bubble up from a focused link. Links are `draggable={false}`; dnd-kit's 4px
  activation distance keeps a plain click from starting a drag, and a real
  drag that starts on a link still moves the card. The link colour is
  `--text-link` (body text colour) with an accent underline
  (`--text-link-underline`): a blue link text failed WCAG AA on the yellow,
  teal and green card tints (2.6-3.6:1), body text clears it everywhere.
- **Marquee select, copy and paste of cards (v0.0.38).** Dragging on empty
  canvas draws a box and selects every card it touches; the selection stays
  after release and a floating bar offers Copy. Shift-drag adds to the
  selection, a click on empty canvas or Esc clears it. Copied cards can be
  pasted with a "Paste N cards" button (with a × that forgets the copy, as does Esc once nothing is selected) at the bottom of each list, or Ctrl+V
  into the list under the pointer. Cards only for now; lists are not
  selectable. Where things live:
  `store/selectionStore.ts` is a second Zustand store for the selection and
  the clipboard -- transient UI state, so it stays out of `boardStore`'s
  history and persistence, and the clipboard survives a board switch (paste
  into another board works). A card reads `useIsCardSelected(id)`, a boolean,
  so a marquee re-renders only the cards it gains or loses. The store prunes
  ids that leave the board (deleted cards, board switch).
  `domain/clipboard.ts` (pure) holds the rules: `cardsInBoardOrder` (copy in
  board order, dropping trashed cards) and `pasteCardsIntoList` (fresh ids via
  `copyCard`, bottom of the list, cut off at the 50-card limit -- the button
  says "Paste 2 of 5 cards" when it will). `boardStore.pasteCards` puts it in
  `withHistory`, so a paste is one undo step. The marquee itself is
  `features/board/useMarqueeSelection.ts`: it writes the box's transform and
  size straight to a fixed-position div (no React state per pointer move, like
  the column resize) and hit-tests live `getBoundingClientRect`s, clipping each
  card to its list's scroller so a card scrolled out of view is not selected.
  It ignores presses on cards, headers and controls, on the scrollbar, and on
  anything portalled out of the canvas (React bubbles those events through the
  tree). dnd-kit is untouched: its sensor only listens on cards and headers.
  Ctrl+C/V/Esc are entries in the shortcut registry (see below).

- **Keyboard shortcut system.** One registry, one listener, one help dialog,
  all in `features/shortcuts/`. Adding the 30th shortcut is one line in
  `registry.ts`'s `SHORTCUTS` array, written with a `global(...)`,
  `card(...)` or `list(...)` helper: `{ id, keys, label, run }` plus
  optional `whileTyping` (fire in a text field; off by default), `allowRepeat`
  (fire on key-hold; off by default, on for focus movement) and `when` (an
  extra condition -- while false the entry is skipped and the browser keeps
  the key, which is how Ctrl+C still copies text when no card is selected).
  Keys are strings (`"n"`, `"shift+n"`, `"mod+z"`, `["e", "f2"]`; `mod` is
  Ctrl or Cmd), parsed once in `keys.ts`. Nothing else needs editing: the help
  dialog (`ShortcutsDialog.tsx`) renders `SHORTCUTS` grouped by scope, so it
  cannot drift from what works, and only the mouse gestures, typing keys and
  dnd-kit's own keyboard drag are listed by hand. Design decisions:
  - **Scopes.** `global` fires anywhere; `card` needs a card element itself
    focused; `list` needs a list header focused. Focus is read from the DOM
    (`dom.ts` `focusTargetOf`, off `data-card-id`, `data-list-header` and
    `data-list-id`) -- dnd-kit already makes both focusable, so "the focused
    card" needs no state. Focus on a button *inside* a card is not "a card
    focused", so that button keeps its own keys. A narrower scope is checked
    before `global`.
  - **One listener** (`useShortcuts.ts`, mounted in `BoardCanvas`) writes the
    two rules that hold for every shortcut once: typing is sacred, and during
    a keyboard (or pointer) drag it stands aside. A drag is detected by the
    `aria-pressed` dnd-kit puts on the dragged card or header.
  - **Clash check.** `findClashes` runs at module load in dev and
    `console.error`s two entries with the same keys in the same scope.
  - **Focus movement** (`navigation.ts`) walks `cardOrder`/`listOrder` from the
    store and only calls `.focus()`; left/right picks the card in the
    neighbouring list whose vertical middle is closest, skipping empty lists.
    Arrow keys also connect cards and headers (up from the first card, down
    from a header) so `D` is reachable without tabbing through every button.
  - **Some actions press the existing button** rather than duplicating its
    logic: `T` clicks the card's `data-thots-toggle` (thots open state is
    local to `CardItem`) and `E`/`F2` click the title (start editing is local
    to `InlineEditable`). `N`/`Shift+N` call `addCardAt` (`domain/ordering.ts`
    `insertAt`, 50-card guard, returns the id or `null` -> toast) inside
    `flushSync`, so the new card exists to be pressed, then open it in rename.
  - **Focus comes home.** `InlineEditable` hands focus back to its nearest
    focusable ancestor (the card or header) after Enter/Esc, but not after a
    blur -- so `N`, type, Enter, `N` works with no mouse. It does so in an
    effect after the textarea unmounts; moving focus earlier would blur the
    field and commit twice.
  - `?` opens the dialog through `store/shortcutsDialogStore.ts`, so the
    toolbar button and the shortcut share one open state.
  Not built: remapping keys, a command palette (`PLAN.md`'s "not being built").
  Ctrl/Cmd+K (search, below) is registered here.

- **Search across all boards.** Ctrl/Cmd+K (or the toolbar magnifier) opens a
  shadcn `CommandDialog` (cmdk) with cmdk's own fuzzy filter off
  (`shouldFilter={false}`): matching is ours, in `domain/search.ts`.
  - **Matching is pure.** `searchBoards(sources, query)` is a case-insensitive
    substring match on title, pregame and postgame thots. It walks
    `listOrder` then `cardOrder`, never the flat `cards` table, so trashed
    cards and cards in trashed lists (which stay in `cards`) are skipped for
    free. One hit per card (first matching field wins), capped at 100, and an
    empty query returns nothing. `excerptAround` collapses whitespace and cuts
    a snippet around the match; it uses a regex rather than `toLowerCase`
    indices, which drift on characters whose lower-case form has another
    length.
  - **Where the boards come from.** `store/searchSources.ts` (the one place
    that knows): `flushPersist()`, then the active board from the store (so
    edits not yet saved count) followed by every other board via
    `loadPersistedBoard`, newest first. Boards that fail to load are skipped;
    search never writes. It runs once when the dialog opens: `SearchPanel` is
    inside Radix's content, which only mounts while open, so a lazy
    `useState(loadSearchSources)` loads on open and the query resets by
    unmounting -- no effect, no reset code.
  - **Opening a result** calls `switchBoard` if needed, then `revealCard`
    (`features/search/revealCard.ts`): waits (up to ~60 frames) for the
    `data-card-id` element to exist, scrolls it into view, and sets
    `data-found` on it. `CardItem.module.css` turns that into a one-off pulse
    on the card's `::after`: the inset ring and wash are static and the
    keyframes change only `opacity`. The attribute is removed on the pseudo's
    `animationend` (children's animations bubble up, so it checks the target).
    Duration is the new `--duration-highlight` token.
  - Open state is `store/searchDialogStore.ts`, shared by the button and the
    shortcut, like the shortcuts dialog. Not built: a "this board only"
    toggle, filtering the board while typing, auto-opening a card's thots.

- **Special card types (divider, note).** A card can be switched to a type
  from its customise panel's "Card type" choice. It is one optional field,
  `Card.kind` (`domain/types.ts`), absent for a normal card, so old boards
  load unchanged with no schema bump -- the same approach as `trash`.
  - **Rules live in one table.** `domain/cardKinds.ts` holds
    `CARD_KIND_SPECS`: per type, a `label`, whether it is `numbered` and
    whether it `hasThots`. Numbering (`domain/numbering.ts`), search
    (`domain/search.ts`), `CardItem` (the thots button, right-click, thots
    section), `CardOverlay` and `CustomizePanel` all ask `specOf(card)`
    rather than checking `kind === "divider"`.
  - **Adding a type** is: add its name to `CARD_KINDS` (`types.ts`), one row
    in `CARD_KIND_SPECS`, and a `.<name>` class in `CardItem.module.css`
    (`CardItem` applies `styles[card.kind]` on the same `<article>`, so
    drag, buttons and selection all keep working). The panel lists it
    automatically.
  - **Not numbered means not counted.** `computeCardNumber` counts only
    numbered cards, so "1, 2, divider, 3". It now also reads `state.cards`,
    still one primitive per card, so `useCardNumber` keeps its `Object.is`
    bail-out. (Since v0.0.53 numbering is one pass per list, still counting
    numbered cards only -- see "Continued numbering" below.)
  - **Switching type loses nothing.** `setCardKind` (through `withHistory`,
    one undo step) only sets `kind`; colour and both thots stay on the
    record. A type without thots hides them and search skips them; switching
    back shows them again. Copies, duplicates, transfers and trash spread the
    whole card, so they carry `kind` with no extra code.
  - **Unknown `kind`s degrade.** `deserializeBoard` runs `withKnownKinds`,
    which drops a `kind` this build doesn't know (a newer version, a
    hand-edited backup) so the card loads as a normal one. It returns the
    same `cards` object when nothing needs stripping.
  - **Look.** A divider is a heading line: the label is the card's title,
    the 2px line takes the card's colour, else the list's, else a neutral
    border (the label stays `--text-secondary`: mixing a possibly
    `transparent` accent into text drags its alpha down). A note is a dashed,
    small-radius card with an italic label whose wash is the card's own
    colour or `--note-accent` (yellow, new token), ignoring the list's accent.
    Only paint differs; nothing animates beyond what a card already does.
    A lifted divider gets a raised surface (`.divider.overlay`).
  - Every card counts toward the 50-card limit, dividers and notes included
    (the owner's call). Not built: a separate "add a divider" composer, and
    collapsing the section under a divider.

- **Custom colours (v0.0.44).** The swatches in the customise panel gain a
  "+" that opens a shade area, hue slider and hex box (`react-colorful`, ~2 KB,
  restyled onto tokens in `CustomColorPicker.module.css`). Recent picks show
  after the palette. The picker opens inline inside `CustomizePanel` rather
  than as a second popover: the panel's `Popover` closes on any pointerdown
  outside itself, and a portalled second popover would count as "outside".
  - **Data.** `color` on `List` and `Card` is `ItemColor = PaletteColor |
    HexColor` (`domain/types.ts`); `HexColor` is a branded lowercase
    `#rrggbb` that only `parseHex` (`domain/colors.ts`) can produce. Old
    boards hold palette names, which stay valid, so no schema bump.
    `deserializeBoard` runs `withKnownColors` over lists and cards: `#FFF`
    is normalised, anything unreadable is dropped to "no colour", never a
    failed load. Backups, transfers and search all load through it.
  - **CSS.** `accentCss(color)` returns `var(--palette-x)` or the hex, and is
    written to the same `--card-accent` / `--list-accent` properties as
    before, so the tint, divider line and drag overlay needed no changes.
    User colours are never filtered or transformed (Excalidraw's "picked
    colour isn't the colour I see" bug).
  - **Readable text.** `cardInk` (`domain/colors.ts`) blends the accent at
    45% over the card surface, exactly as `--card-tint` paints it, and if
    the theme's text falls below 4.6:1 (4.5 plus a rounding margin) switches
    the card to white or black -- the only pair that reaches 4.5:1 on every
    background. `inkOf` (`domain/cardKinds.ts`) supplies the effective accent
    (a note ignores its list's colour; a divider has no tinted background).
    The result is a `data-ink` attribute; `CardItem.module.css` re-points the
    text tokens (and `color`, and `--text-link`, which was resolved at :root)
    for that card. Palette colours never switch. The JS mirrors of the
    surface/text tokens are in `styles/surfaces.ts`, like `motion.ts`.
    Lists don't switch: a 25% tint of even pure white leaves ~7:1 for the
    theme's text.
  - **One drag, one write.** While the picker is dragged or a hex typed, the
    colour is a *preview*: `CustomizePanel` holds a draft and the owner
    (`CardItem`, `ListColumn`) shows it through local `previewColor` state,
    so previewing never touches the store, undo stack or disk. The draft is
    saved once, when the panel closes or a hex is confirmed with Enter.
    Escape (seen in a capture-phase listener, before `Popover`'s own handler
    closes and would save) discards it. Palette and recent swatches save
    immediately, as before. A bad hex gets a red outline and a message on
    blur/Enter and changes nothing.
  - **Recent colours** (`store/recentColorsStore.ts`): last 8, per browser in
    `localStorage`, not per board, and outside undo history. Each one has a
    small × on hover or keyboard focus (`forget`) that removes it from the
    list only; lists and cards already using it keep the colour, and a saved
    colour that isn't in the list still shows as a swatch, without a ×. The
    palette swatches have no ×: they are fixed.

- **Blank titles (v0.0.47).** Card and list titles may be empty. The store
  never enforced otherwise; the rule lived in two UI components. `Composer`
  now submits an empty draft (Escape, blur and × still close without adding),
  and `InlineEditable` gained an `allowEmpty` prop -- passed by card and list
  titles, withheld by the board name, which the switcher needs something to
  show for. A blank title's button is kept one line tall by
  `.display:empty::before` (a zero-width space), so it is still clickable and
  the drag overlays do the same in JS. Places that print a title in a
  sentence (delete dialog, trash, search, transfer menus) fall back to
  "Untitled list" / "Untitled card".

- **Light theme (v0.0.48).** Dark / Light / System, per browser.
  - **Tokens, not components.** `tokens.css` keeps the dark values on `:root`
    and gains `:root[data-theme="light"]`, which overrides only the neutral
    tokens (surfaces, borders, text, accent, shadows) under the *same names*.
    No component changed its CSS. shadcn follows for free through the
    `@theme inline` bridge. The palette, `--note-accent` and the ink pair are
    deliberately not themed: an accent must read as the same colour on both.
    `color-scheme` flips with it so native scrollbars and inputs match.
  - **No flash.** A tiny inline script in `index.html` sets `data-theme` (and
    shadcn's `.dark` class) from `localStorage["boardkit:theme"]` before first
    paint. `store/themeStore.ts` then owns it: it keeps the choice, the
    attribute, the class and the resolved theme in step, and follows the OS
    live while the choice is System. `domain/theme.ts` is the pure half
    (`resolveTheme`).
  - **Contrast is theme-aware.** `cardInk` / `inkOf` now take the resolved
    theme and read that theme's card surface and text from
    `THEME_SURFACES` (`styles/surfaces.ts`, the JS mirror of the tokens).
    `CardItem` and the drag overlay read `useResolvedTheme()`. Every palette
    colour clears 4.5:1 at the existing 45% tint on both themes (worst case:
    yellow on dark, 4.87; purple on light, 8.18), so the tint strength did
    not need a per-theme token.
  - **Nothing animates on switch.** The theme change is one attribute flip;
    no `transition` is added on colours.
  - `dark:` classes in shadcn components now activate in dark mode (they
    never did before, because no `.dark` class existed). They resolve through
    the same bridged tokens. The toaster is given the resolved theme
    explicitly, since it would otherwise read `next-themes`, which nothing
    provides.

- **Board background colour (v0.0.49).** Each board can have a colour behind
  its lists, set from the board menu's "Background…".
  - **Data.** `BoardState.background?: BoardBackground`, a tagged union that
    today has one member, `{ kind: "color", color: ItemColor }` (palette name
    or hex), so the image variant is a new member, not a change. Optional, so
    old boards load unchanged. `domain/background.ts` cleans it on load
    (`knownBackground`): anything unreadable degrades to "no background".
    `persistence.ts`'s content picker is now exported as `boardContent` and is
    the only place that lists a board's saved fields (backup export uses it
    too); `background` is always present as a key, because a loaded board is
    spread over the live store and a *missing* key would leave the previous
    board's background showing. Duplicate board and "new board from these
    lists" carry it over.
  - **Undo.** `setBackground` goes through `withHistory` like any edit.
    Picking a custom colour is one drag = one write: `useColorDraft`
    (extracted from `CustomizePanel`, now shared) previews live and saves once
    when the panel closes or a hex is confirmed; Escape discards. The preview
    lives in `store/backgroundPreviewStore.ts`, never in the board store.
  - **Rendering.** `BoardBackdrop` is a separate layer behind the lists
    (`z-index: -1` in an isolated canvas), subscribed to the background alone,
    so a picker drag repaints one element and re-renders no list. The colour is
    the `--board-background` custom property. It applies as-is in both themes:
    an explicit user choice, and lists and cards sit on their own surfaces.
  - **Readable chrome.** Only controls with no surface of their own sit on the
    background: the toolbar icons and "Add a list". `chromeOnColor`
    (`domain/colors.ts`) leaves them alone while the theme's dimmer text
    reaches 4.5:1 on the colour; otherwise it picks pure black or white text
    (always >= 4.58:1; mid-tones like blue need it, neither scheme's own text
    clears 4.5:1) plus the scheme whose surfaces suit it. Applied as
    `data-scheme` / `data-ink` on just those elements. `tokens.css` now
    declares the neutral tokens for `[data-scheme="dark|light"]` as well as
    the root theme, so any subtree can force a scheme; lists and cards never
    do. `PALETTE_HEX` in `styles/surfaces.ts` mirrors the palette for this.
  - **Export.** The backdrop is not inside the captured rail, so PNG/PDF save
    and copy-as-image fill behind it explicitly (`exportBackground.ts`). Copy
    stays transparent when the board has no background, as before.

- **Board background image (v0.0.50).** "Background…" also takes a picture,
  with a dimming slider. The third `BoardBackground` variant is
  `{ kind: "image", imageId, wash, average }`.
  - **Storage.** `localStorage` holds about 5 MB for the whole app, so the
    picture is never on the board: it is a `Blob` in IndexedDB
    (`store/imageStore.ts`, on the existing `store/idb.ts` key-value store,
    keys `boardImage:<id>`), and the board keeps only the id. Choosing a file
    goes `prepareBackgroundImage` (`features/board/backgroundImage.ts`: canvas
    resize to at most 2560px, WebP at 0.8 with a JPEG fallback, plus the
    average colour) -> `saveImage` -> only then `setBackground`, so a board
    never points at an image that failed to save. A 6.5 MB test PNG stored as
    290 KB.
  - **A missing image is not an error.** `store/imageUrlStore.ts` caches one
    object URL per image (`undefined` = not looked yet, `null` = not there).
    `useBackdrop` treats `null` as no background at all, so the board and the
    toolbar fall back to the theme's default.
  - **Clean-up has two halves, on purpose.** Deleting a board releases its
    image unless another board still shows it (duplicates share an `imageId`);
    the remaining boards are passed in, because the registry in storage is
    saved on a delay and still names the deleted one. Replacing or removing an
    image does **not** delete it: undo can bring that background straight
    back. `sweepUnusedImages` (run from `main.tsx`) deletes every unreferenced
    image at start-up, when history is empty. Both refuse to delete anything if
    any board fails to load -- that board may use the image.
  - **Backups.** `BackupFileV1` gained an optional `images` record
    (`imageId -> { type, base64 }`), so no version bump and old files still
    import. `buildBackup` is async and includes only images the boards use, once
    each; import writes them back into IndexedDB *before* adding the boards,
    skipping any already stored. Automatic folder backups include them too.
    Backups with images are larger (base64 is a third bigger than the file);
    the panel says so.
  - **Rendering.** Two static layers in `BoardBackdrop`: the picture
    (`background-size: cover`, `will-change: transform`) and a `--surface-app`
    layer whose `opacity` is `wash` -- dark theme dims, light theme lightens,
    and only `opacity` is ever set. The canvas does not scroll (the lists do,
    above it), so scrolling and dragging repaint nothing here; it is not
    `background-attachment: fixed`. Frame times were not measured (the
    browser pane was hidden); the design is what keeps it cheap. The slider
    follows the picker's rule: preview live via `backgroundPreviewStore`, one
    write on release.
  - **Toolbar tone.** A picture has no single colour, so `washedColor` blends
    the stored average toward the theme's page colour by `wash`, and
    `chromeOnColor` picks the toolbar's scheme/ink from that. An average can
    hide a bright or dark corner; toolbar pills keep their own surfaces, so
    only the bare icons are affected.
  - **Export.** The backdrop is not in the captured rail, so
    `exportBackground.ts` `withBackdrop` paints the colour, or the picture
    cropped to cover plus the wash (reading the same `--surface-app`), behind
    it. Saves pass the page colour as a fallback for boards with no background;
    copy passes none and stays transparent.
- **Continued numbering (v0.0.53).** A list can continue the numbering of the
  list to its left instead of starting at 1: right-click its header, or click
  the number on its first card. Its header's count pill then shows the
  range it covers ("5–7") instead of the card count, which moves to the
  pill's tooltip -- no extra header chrome, and it says where the list sits
  in the sequence rather than only that it continues. The list a run starts
  from shows its range too ("1–10"), via `useIsNumberingContinued` -- a
  boolean selector on the next list's flag, so it only re-renders when that
  link changes.
  - **One flag, linked by position.** `List.continuesNumbering` is a boolean,
    not a pointer to another list. The link follows board order, so moving or
    deleting lists can't leave a dangling reference, and chains (C continues
    B continues A) fall out of `numberingOffset` walking left. The leftmost
    list ignores the flag but keeps it, so moving it back restores the link.
    Duplicate and move-to-board copy the flag with the rest of the list.
  - **Numbered per list, not per card.** `useCardNumbers(listId)` returns the
    whole list's numbers in one pass, compared with `useShallow`, and
    `ListColumn` passes each card its number as a prop. This replaced the
    per-card `useCardNumber`, which scanned the list once per card on every
    store update (`PLAN.md` item 1). A card whose number didn't change still
    bails out of `memo`. The cost now is one pass over the list and the lists
    it continues, per list, per update -- short by design.
  - **Toggled from the list, not the card.** The switch is a "Numbering" row
    in the list's customise panel (hidden for the leftmost list) and a
    checkbox in the header's right-click menu. It used to be the first card's
    number itself, but a clickable number inside a draggable card was easy to
    hit by accident and needed its own drag and alignment workarounds; every
    number is now a plain span and cards take no numbering callbacks.

- **Number styles (v0.0.57).** Card numbers have two independent style
  controls, both optional fields so older boards load unchanged:
  - **Format is per list, emphasis is per card.** `List.numberFormat`
    (plain, padded, hash, roman, letters) sets how every number in a list is
    written, because a sequence only reads as one if it's written one way
    ("1, ii, 3" looks like a bug). `Card.numberEmphasis` (badge, ring, bold,
    muted) picks out a single card without breaking the sequence. Format is
    in the list's customise panel, emphasis in the card's, and the selection
    bar's "Number" menu sets emphasis on every selected card in one undo step
    (`setCardsNumberEmphasis`, which also serves the single-card case).
  - **Text in `domain/`, paint in CSS.** `domain/numberStyle.ts` only turns a
    number into text (`formatNumber`). Emphasis is a `data-number-emphasis`
    attribute on the card, styled in `CardItem.module.css`, the same way
    `data-ink` works. The number's text sits in its own `.numberText` pill, so
    the strip keeps its size and emphasised cards stay lined up.
  - **Long formats widen the strip.** Roman and hash can outgrow the 32px
    strip ("lxxxviii"), so those lists override `--card-number-gutter` with
    `--card-number-gutter-wide` on the column, and every card inherits it
    through CSS. The drag overlay is portalled outside the column, so it sets
    the variable again itself, just as it does for `--list-accent`.
  - The format comes down to `CardItem` as a primitive prop next to `number`,
    so changing it re-renders that list's cards and nothing else.
  - **Hiding is display only (v0.0.60).** `List.numbersHidden` is a separate
    flag, not a sixth format, so hiding keeps the chosen format. It still
    shows up in the panel as a final "Hidden" choice in the "Numbers" row,
    and picking any format clears the flag in the same undo step.
    `domain/numbering.ts` ignores the flag, so the hidden cards still count:
    a list continuing from a hidden one keeps its "5–6". Hiding happens where
    the number is handed out: the column passes `number={null}` to its
    cards, and `useCardNumber` (the drag overlay) returns `null`. Both paths
    were already there for cards that aren't numbered, so a hidden list's
    cards drop the number strip and the card-level emphasis row for free.
    The header shows the plain count instead of a range.

- **Card highlights (v0.0.58).** A card can wear a border colour of its own,
  set in its customise panel under "Highlight":
  - **Separate from `color`.** `Card.highlight` is its own `ItemColor`, so a
    red-tinted card can still get a blue ring. `Card.highlightStyle` (ring,
    outline, dashed, double, top bar, pulse; absent = ring) is kept when the
    colour is cleared, so turning the highlight back on restores it. Both
    are cleaned on load by `withKnownHighlights` (`domain/highlight.ts`).
  - **Paint only, never size.** Every style is box-shadow or `outline`,
    never border width or padding, so a highlighted card is exactly the size
    of its neighbours and switching styles never shifts the list. The card's
    shadow is `var(--highlight-ring), <whatever else>` everywhere (rest,
    hover, selected, dragging, overlay), so those states stack on top of
    the highlight instead of wiping it. `--highlight-reach` says how far a
    style sticks out, and the selection ring sits just outside that.
  - **Pulse animates opacity only**, on a `::before` overlay drawn once, and
    is held still under `prefers-reduced-motion` (the global rule would
    otherwise shorten the endless loop into a strobe).
  - **Many cards at once (v0.0.59).** The selection bar's "Highlight" menu
    sets a colour (palette, recent custom colours, or none) or a style on
    every selected card in one undo step. The store actions take a list of
    ids (`setCardsHighlight`, `setCardsHighlightStyle`), and a single card's
    panel passes a list of one -- the same shape as `setCardsNumberEmphasis`.
    All three share `patchCards` in `boardStore.ts`.
  - Dividers have no border to draw on, so `CardKindSpec.highlightable` is
    false for them: the highlight is kept, hidden, and offered again when the
    card switches back to a type that has one.

- **A card drag is one transaction (v0.0.65).** Crossing into another list
  mid-drag used to be a recorded store write, so Esc left the card moved and
  one drag could leave several undo steps. Now:
  - **Still a real write, just not a recorded one.** Drag-over keeps writing
    `cardOrder` (each list's `SortableContext` reads its items from the
    store, so a separate preview layer would not work), through
    `moveCardBetweenLists`, which no longer goes through `withHistory`.
  - **The snapshot is a reference.** `beginCardDrag` keeps the pre-drag
    `cardOrder` as `cardDragOrigin` on the store. Nothing is copied, because
    slices are never mutated. It is live-session state like `history`, and
    never persisted.
  - **Drop settles, cancel rolls back.** `endCardDrag` applies any final
    within-list reorder and then calls `settleCardDrag`
    (`domain/cardDrag.ts`). That records one `{ cardOrder: origin } ->
    { cardOrder: final }` entry, or nothing (restoring the origin's own
    references) if the card ended where it began. The comparison is by
    content, because `pushEntry`'s reference check can't see an out-and-back
    drag. `cancelCardDrag` (Esc, or a release outside every list) puts the
    origin back.
  - **Undo/redo are ignored while `cardDragOrigin` is set**, so they can't
    rewrite the order the drag is about to settle against.
  - **Tests.** Vitest (`npm test`), starting with `domain/cardDrag.test.ts`.
    `domain/` is React-free precisely so it can be tested like this.

- **Collapsing a list (v0.0.66).** A list folds down to a thin strip: title
  written sideways, card count, icon, and the list's own accent tint.
  - **A view setting, outside `lists`.** The flag lives in a board-level
    `collapsedLists` slice (`Record<ListId, true>`), not on `List`. Undo
    restores whole `lists` snapshots, so a flag on the list would be rolled
    back by undoing any unrelated rename. `setListCollapsed` skips
    `withHistory`, and no history patch ever names the slice, so no undo
    can touch it. It is saved with the board (`boardContent`), carried by
    board duplication and "new from layout", and cleaned on load
    (`knownCollapsed` drops flags for lists that no longer exist).
  - **Same sortable, different body.** A collapsed `ListColumn` renders the
    same `useSortable` `<section>` with only a `CollapsedStrip` inside, so
    list reordering and the header menu work unchanged. Its cards are not
    rendered; numbering still counts them, because it reads the store.
  - **Drop target.** The strip is its own droppable, typed
    `list-collapsed`. The collision filter checks it with `pointerWithin`
    before anything else, so the pointer has to be on the strip; nearest
    centre would let a tall neighbour win. There is no mid-drag preview (the
    strip shows no cards to open a gap in; it lights up instead). On drop,
    `endCardDragInto` appends the card and settles the drag as one undo
    step, or rolls it back if the list is full.
  - **Animation without animating width.** `animateListCollapse` is FLIP:
    measure every column, apply the change with `flushSync`, then play each
    moved column from its old position with a Web Animations `transform`,
    and fade the toggled column in with `opacity`. It uses WAAPI rather than
    inline styles so it never fights dnd-kit's inline transforms, and it
    divides by the rail's zoom so the slide stays right at any zoom level.
  - **One entry point.** `toggleListCollapsed` serves the header button,
    the strip, the context menu and the `c` shortcut, and hands keyboard
    focus from the old header to the new one. Search opens a collapsed list
    before revealing a card in it (`expandListOf`).
- **Damaged boards are repaired, never silently replaced (v0.0.67).** Before
  this, a saved board that failed validation loaded as `null` and the app
  put an empty board in its place, which the next save wrote over the
  original. Now:
  - **Repair, not rejection.** `domain/repair.ts` rebuilds a board from
    whatever parses: ids pointing at nothing and repeats are dropped, a list
    without a card order gets `[]`, a card in two lists stays in the first,
    and lists or cards nothing points at are put back (orphan cards go into
    "Recovered cards" lists, 50 at a time). Only non-object entries are lost.
    `readBoard` in `persistence.ts` returns `ok | repaired | unreadable`;
    `unreadable` is kept for non-objects, unknown (newer) versions, and
    boards with nothing left. Unknown optional values (an icon from a newer
    build) are still dropped silently: forward compatibility, not damage.
  - **The original is set aside first.** `openPersistedBoard` (used only for
    the board going on screen) copies a damaged board's raw text to
    `boardkit:damaged:<id>` before returning the repair, reusing an
    identical copy and giving different damage a timestamped key, so no copy
    is overwritten. If storage refuses the copy, the board is *held*:
    `writeBoard` skips it until the user chooses.
  - **Other readers stay strict.** `loadPersistedBoard` (search, transfers,
    backup, the image sweep) returns only healthy boards, so a transfer can
    never write a partial copy back over the original.
  - **The user chooses.** `recoveryStore` holds the active board's damage;
    `RecoveryNotice` offers the latest backup (the newest file in the backup
    folder that has this board, by id; while backups are active it is looked
    up as the notice opens, so the button names its date), "Restore from a
    backup file…", or "Continue with what was recovered" / "with an empty
    board". Continuing loses nothing while the original is set aside; when
    it could not be, it would overwrite the only copy, so it asks first.
    Each choice releases the hold and saves at once. A restore is one undo
    step (`replaceBoardContent`). Until then `collectBoards` counts the
    active board as unreadable, so new backups carry its last backed-up
    version rather than the repair, and other boards keep being backed up.
  - **Trying it.** Opening the app with `?damage-test` adds a "Damage test"
    board with one card replaced by a number, and opens it
    (`app/damageTestFromUrl.ts`, imported first in `main.tsx` so it writes
    before `boardStore` reads). Four cards survive; the notice reports one
    lost entry. Other boards are untouched. There is only ever one test
    board: the newest is reused. Healthy, it gets another card broken (it
    can be in a backup by then, so restoring the latest backup can be
    tried); still damaged, it is just reopened so its notice can be
    answered, rather than damaged test boards piling up. While backups are active
    and no backup has the board, the notice says so in place of a restore
    button that could only fail. Verified end to end against an origin-
    private folder (`navigator.storage.getDirectory()`) stored as the
    backup folder, which needs no picker.
  - **Tidying up.** Deleting a board removes its set-aside copies, and
    startup drops any whose board no longer exists
    (`removeOrphanedSetAside`), so repeated tests leave nothing behind.

## Unknown fields are kept (2026-10-08)

A saved board can carry fields this build does not know: a newer Boardkit's,
or Linkkit's on the shared site. An older tab must never drop them when it
saves. Lists and cards were already kept whole by `repair.ts`; now the board
too: its unknown top-level fields are read into `BoardState.extras` (a
sub-object, so they can never land on the store's own fields) and written
back at the top level by `serializeBoard`. Trash entries keep their extra
fields as well. `extras` is merged whole across tabs (`merge.ts`) and copied
by duplicate. The stale fields early versions saved (`boards`, `boardId`,
`history`) are still dropped. Unknown *values* of known fields (a colour
this build can't read) are still dropped, as before.

## Embed mode for the gauntlet canvas (2026-10-18, v0.0.94)

`?embed=1&id=<board id>` makes the page a frame on the gauntlet canvas
(gauntlet `GAUNTLET-PLAN.md`, phase 3). `store/embedStore.ts` reads the
address once, as the stores load, because the board store's first state
depends on it.

- **Which board.** `loadInitialState` opens the named board, not the
  registry's active one, and writes nothing while opening (no first-run
  seed, no orphan sweep, no image sweep). A board not in the list sets the
  status to `missing`; the empty board in the store is a placeholder that
  is never shown or saved.
- **Never writes "active".** `persistRegistry.ts`'s `writeRegistry` keeps
  the stored `activeBoardId` in embed mode, so a registry write from a
  frame (a merge, a rename) can't change which board `/boardkit` opens.
- **Never another board.** `switchBoard`, `createBoard`, `duplicateBoard`,
  `createBoardFromLayout` and `deleteBoard` do nothing in a frame; search
  looks at this board only; `?damage-test` is ignored; the missing-boards
  notice has no "Open". When the open board is deleted elsewhere,
  `adoptBoardList` sets the status to `deleted` instead of opening the
  newest board. While the status isn't `ok` the store saves nothing and
  ignores other tabs (`mayWrite`), so a deleted board is never brought back.
- **One backup writer.** `autoBackup.ts` takes a Web Lock
  (`boardkit-auto-backup`) in every copy, tabs and frames alike; only the
  holder writes. It also schedules a backup on `storage` events for
  `boardkit:board:*` and the registry, since the writer may not have the
  edited board open, and a BroadcastChannel tells the other copies when the
  folder is chosen, resumed or turned off. The stop function `initAutoBackup`
  returns releases the lock (tests start the module afresh each time).
- **Protocol.** `app/embedBridge.ts` speaks the canvas protocol in
  `domain/embed.ts` (same as Linkkit's): ready / status / scroll (of
  `[data-board-canvas]`) / flushed with `busy` while a text field has focus.

## Links on cards, lists and the board (2026-10-23, v0.0.105)

- `url` is an optional field on `Card`, `List` and `BoardState` (the board's
  own, a top-level field of the saved board like `background`). Only links
  `domain/url.ts` accepts (http/https) are ever stored; `repair.ts` drops any
  other on load, silently, as it does for unknown colours.
- The board's `url` is a content slice: it is in `boardContent`, the store's
  save trigger and `CONTENT_KEYS`, undone as a patch, and merged on its own
  like the background (both tabs changing it is a `link` conflict).
- UI: `components/LinkIcon` (a plain `<a target=_blank rel=noopener>` that
  stops presses, marked `data-link-open`), `components/LinkPrompt` (the
  field), `store/linkPromptStore` (which field is open), and
  `features/board/links.tsx` / `LinkPromptHost.tsx` (menu items, the host
  drawn once per board view). The card's right-click is now a
  `SelectionMenu` (thots, link).
- The gauntlet whiteboard sets and reads links of a board it only shows
  through `app/whiteboard/links.ts` (`setWhiteboardItemUrl`,
  `whiteboardItemUrl`, `useWhiteboardBoardUrl`), one undo step in the store.
- On the gauntlet whiteboard a card is an object the whiteboard picks and
  drags itself (gauntlet GT-6), so the move is not Boardkit's drag
  transaction. `app/whiteboard/cards.ts` `moveWhiteboardCards` makes it:
  inside one board with the store's `placeCards` (pure rule:
  `domain/ordering.ts` `placeCards`, several cards, any lists, one undo
  step); to another board with `insertCards` there and `removeCards` here
  (off the board for good, NOT to its trash: it is a move), one undo step
  in each board's history, which the whiteboard undoes together. Unlike
  `sendCardToBoard` (copy, then trash), so undoing takes the card back out
  of the other board. A card keeps its id on the other board unless that
  board already has one with it. The title as shown carries
  `data-inline-display` (`InlineEditable`), which is how the whiteboard
  tells a press on the title (its own: pick, drag, double-click to type)
  from a press on the card's other buttons (Boardkit's).
- The whiteboard copies and deletes picked cards (gauntlet GT-6 step 3).
  `copyWhiteboardCards` hands over copies of a board's cards (`copyCard`:
  new ids, everything else kept) and changes nothing; the whiteboard puts
  them with `putWhiteboardCards` or keeps them on its page.
  `deleteWhiteboardCards` sends cards to the board's trash with the store's
  `trashCards` (each as `deleteCard` does, all in ONE undo step).
- A card can live outside every list, on the gauntlet whiteboard's page
  (gauntlet GT-6 step 2). `app/whiteboard/cards.ts`: `takeWhiteboardCards`
  removes cards from a board with `removeCards` (off the board, NOT to its
  trash; one undo step) and hands their records to the whiteboard, which
  keeps them in its own page; `putWhiteboardCards` puts such records into a
  list at a place with `insertCards` (one undo step; a new id only when the
  board has that id). The records come back from outside (the whiteboard's
  saves, backups, files), so they are read as a saved board's cards are
  (`readWhiteboardCards`: `readBoard` over a one-list board, so unknown
  colours, kinds and highlights are dropped, never the card).
  `app/whiteboard/WhiteboardCard.tsx` draws one such card with the same
  `CardItem`, from a read-only store holding only that card (no number, no
  list colour, a check circle only if the card has a mark), `inert`: the
  whiteboard picks and moves it.
- Card buttons float, and end-to-end tests exist (v0.0.113, BD-3). The four
  card buttons sit in one group (`.actions` in `CardItem.module.css`,
  `data-card-actions`), absolutely placed over the card's top right corner
  on a solid patch of the card's own tint, so the title reserves no room for
  them. The group is shown and hidden with `opacity` + `pointer-events`
  only (hover, `data-pointer-over`, selected, focus inside, move menu open)
  and is hidden while the title's textarea has focus. It carries
  `data-capture-exclude`, so a copied image never has the buttons. Each
  button keeps its `data-control` marker (the gauntlet whiteboard finds
  them by it). Playwright (`npm run e2e`, `playwright.config.ts`, `e2e/`)
  builds the app and tests the local `vite preview`, never the live site;
  files are `*.e2e.ts` so Vitest skips them, and each test starts from a
  fresh browser profile, so its data is thrown away.
- Card button tooltips are CSS, not `title` (v0.0.114, BD-4). Each button's
  name is its `aria-label` and its `data-tip`; `.actionButton::after`
  draws `attr(data-tip)` under the button, right-aligned so it stays inside
  the list, fading in over `--duration-instant` (the browser's own `title`
  waits about a second). No JS and no extra element per card, so nothing is
  added to a drag frame. A card whose buttons are hovered or focused gets
  `z-index: var(--z-board)`, or the next card would paint over the tooltip.
  The tooltip is always `--ink-light` on `--ink-dark`, because a card's
  colour can re-point the text tokens (`data-ink`). Icons are lucide
  (as `CheckCircle`), sized by `--card-action-size` / `--card-action-icon`.
- New lists start with numbers hidden (v0.0.115, BD-5). `domain/newList.ts`
  is the one place a brand-new list is made (`addList` in the store, and
  `createBoard` for a first run's starter lists): it sets
  `numbersHidden: true`. The saved format is unchanged and an absent
  `numbersHidden` still means shown, so lists saved before this keep their
  numbers with no migration; copies (`duplicate.ts`, `transfer.ts`) keep
  what their original has.
- List header controls show on hover (v0.0.116, BD-6). The header always
  shows its title and count; its buttons (collapse, thots, copy, customise,
  "⋯") are `opacity: 0` until the header is hovered, has focus inside, or
  its menu or customise panel is open (`data-state="open"`,
  `data-customising`), or the whiteboard marks it
  (`data-pointer-over-header`). Opacity only, so each button keeps its room
  and nothing moves; on a device with no hover they always show. The × is
  gone everywhere: "⋯" opens the header's own right-click menu under the
  button (a synthetic `contextmenu` event, as the whiteboard already did),
  and that menu always ends with "Delete list…". One menu, two ways in.
- The CSS tooltip is shared: `styles/tip.module.css` (`.tip`), pulled in
  with `composes` by the card buttons and the list header buttons, so
  there is one tooltip look and one place to change it.
- Undo and redo name their step (v0.0.117, BD-7). `domain/historyLabel.ts`
  `describeStep` works the name out from the step's own before / after
  slices ("add card", "rename list", "delete 3 cards"; "last change" when
  it can't tell), so no store action carries a label and a new action
  needs none. Names are cached per step in a `WeakMap`. The buttons read
  `useUndoLabel` / `useRedoLabel` (a string or `null`), so they re-render
  only when the name changes. Enabled is `--text-primary`; disabled fades
  only the arrow (`--disabled-icon-opacity`), so the tooltip stays readable.
- The backup dot is a button with a rule (v0.0.118, BD-8). It was a
  pseudo-element on the board menu's "▾" with no label. Now
  `domain/backupStatus.ts` `backupDot` returns what the dot says and what a
  click does (`back-up`, `resume`, `choose-folder`, `open-menu`), or `null`
  for no dot; `backupNeedsAttention` is just "is there a dot". `BackupDot`
  (`features/board/BackupMenuItems.tsx`) draws it beside the board's name
  with the shared CSS tooltip. The board menu's open state is held in
  `BoardSwitcher` so the dot can open it for the one case whose answer is
  a line of text there (a board held back from backups).

## Styled words in titles (2026-12-15, v0.0.120, BD-10)

A card's or list's title can have some words in a board colour, bold, italic,
underlined, struck through or highlighted.

- **Stored beside the title, not in it.** `title` stays plain text; `titleFmt`
  holds the same text cut into segments (`"plain"` or `["text", { c, b, i, u, s, h }]`,
  CalendarKit CK-56's format, colours from `PALETTE_COLORS`). It counts only while
  its segments join to exactly `title` (`segsFor`), so search, sorting, history
  labels and LinkKit keep reading plain words, and a writer that doesn't know
  `titleFmt` and changes the title makes it plain instead of styling the wrong
  words. `withTitle` is the one way to set a title: it drops a stale `titleFmt`.
  Rules in `domain/styledText.ts`; repair drops a malformed one.
- **Edited in an editable box.** A textarea can show only one style, so a
  `styled` `InlineEditable` edits in a `contentEditable` div with no React
  children: drawn once from the segments as the edit starts
  (`components/styledTextDom.ts` `renderSegs`), then left to the browser and
  read back on every input (`readSegsFromDom`), so the caret never jumps.
  Styles come only from `StyleBar` (shown over a selection) and Ctrl+B / I / U,
  applied to the segments and redrawn with the selection put back; the
  browser's own formatting and rich paste are turned away. Spans carry the
  style as data attributes drawn by `StyledText.module.css`, the same markup
  in the box and in the title shown, so the two always match.
- Thots fields and the board name stay plain textareas.

## Any colour for styled words (2026-12-16, v0.0.121, BD-11)

- **A styled colour is an `ItemColor`.** `TextStyle.c` takes one of the 8 by
  name or a `#rrggbb` hex, checked by `knownColor` (the same check card and
  list colours use), so save, load, repair, copy, duplicate and export all keep
  a hex and drop anything else, as before. A palette colour is drawn by its
  `data-c` rule; a hex has no rule of its own, so the span also carries it as
  `--styled-color` (`styleVars`) and one `[data-c^="#"]` rule draws it.
- **The bar's picker holds the words.** "Pick any colour" opens
  `CustomColorPicker` inside `StyleBar`. Its shade area and hex box take the
  focus, which would end the edit and lose the selection, so the bar reports
  `onPickerOpenChange` and `InlineEditable` keeps the selected offsets in
  `pickingRef`: blur doesn't commit, the bar stays put, changes go to the held
  words, and closing the picker puts the focus and selection back. A drag
  shows live on the words (the edit is local, nothing is saved per move); only
  where it stopped joins the recent colours.
- **The host chooses the first colours.** `store/styleBarColorsStore.ts`:
  `null` shows the board's 8; the packaged whiteboard board calls
  `setStyleBarColors([...hexes])` (exported from `app/whiteboard/`) to show its
  own colours instead. Page state, never saved in a board.

## Smaller windows (2027-01-01, v0.0.122, BD-12)

- **No width steps.** The board scrolls sideways by design and its lists keep
  their own width, so a narrower window shows fewer lists and nothing else has
  to change: there are no breakpoints. What had to be fixed was chrome sized by
  its text: search results, the selection bar, the board's name.
- **The version has a row, not a corner.** `BoardCanvas` takes a `footer`, a thin
  row under the scroll area on the board's own background; `App` passes
  `VersionBadge`. A fixed badge lay over the scroll bar, and over the last list
  when the lists just fill the window. It costs the lists about 14 px. Embedded
  boards and the whiteboard pass none and are unchanged.
- **The walk.** `e2e/narrow.e2e.ts` opens every page, menu and panel of a full
  board (`e2e/busyBoard.ts`) at every size in `docs/NARROW.md`, and `e2e/fit.ts`
  lists what does not fit. Boxes are compared inside one floating layer only: a
  menu covers the page on purpose. A new page goes on the walk's `PAGES` list.
