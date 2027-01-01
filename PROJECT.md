# BoardKit — project summary

_Last updated: 2027-01-01, v0.0.122_

## What it is

A fast, visual board app in the browser: lists of cards you drag around,
rename instantly, and style per list and per card. Not a project-management
tool or a Trello clone. Trello is the benchmark for drag feel only. Built by
the owner, who is learning frontend, with Claude Code and Codex. Repo:
github.com/AlexLCBranco/boardkit; every push to main deploys on Vercel.
Its home is gauntlet-home.vercel.app/boardkit.
Priorities: drag-and-drop, animation, instant editing, clean code. What
matters most: colours, the two text fields per card ("pregame" and
"postgame thots"), and drag smoothness. Out of scope: accounts, teams,
comments, due dates, notifications, integrations, AI, collaboration.

## Stack

Vite, React 19, TypeScript (strict), Zustand, dnd-kit, CSS Modules + design
tokens for the board, Tailwind v4 + shadcn/ui for menus and dialogs. Tests: Vitest
(`npm test`) and Playwright in a real browser (`npm run e2e`, local build only). No
backend: everything is saved in the browser (localStorage, IndexedDB for
images); every key and database is named "boardkit…" so other apps on the
shared gauntlet site can sit beside it. Layered
`app -> features -> components -> store -> domain`, with
normalised state.

## What works now

- Every page, menu and panel fits a 1280 x 1024 monitor, half of a big
  screen (960 wide) and half of a small one (640 wide). A test opens all of
  them at nine window sizes and fails when something is cut or covered.
  What gives way at each size: `docs/NARROW.md` (v0.0.122, BD-12)
- Words selected in a card or list title can take any colour: the bar's
  "+" opens the same colour picker cards and lists have, and recent
  colours sit beside the 8. The gauntlet whiteboard can give the bar its
  own colours (`setStyleBarColors`) (v0.0.121, BD-11)
- Select a few words while typing a card or list title: a small bar over
  them makes just those words one of the board's colours, bold, italic,
  underlined, struck through or highlighted (Ctrl+B / I / U work too).
  Saved with the board, kept by copy and paste, one undo step; search
  still reads the plain words, and old boards open unchanged (v0.0.120,
  BD-10)
- The app writes its name "BoardKit" (and "LinkKit"), capital K, in the
  tab and every message (v0.0.119, BD-9)
- The orange dot beside the board's name means "your backup needs you".
  Point at it and it says why (no backup yet, none for a week, or
  automatic backup has stopped); click it and it does the fix: saves a
  backup, turns backups back on, or lets you pick a folder. It goes away
  when backups are fine (v0.0.118, BD-8)
- The undo and redo arrows are bright when they can be used and faint
  when they can't. Pointing at one names the step at once: "Undo: add
  card", "Redo: rename list", or "Nothing to undo" (v0.0.117, BD-7)
- A list's header shows its title and count. Point at the header and its
  buttons appear (collapse, thots, copy as image, customise, "⋯"), each
  with a name that shows at once; nothing moves. Delete list is inside
  "⋯" (and the right-click menu), no longer one click away; it still asks
  first and undo brings the list back (v0.0.116, BD-6)
- A new list starts with its card numbers hidden; Customise → "1 2 3"
  shows them. Lists made before keep what they had (v0.0.115, BD-5)
- A card's four hover buttons are clear pictures (note, palette, arrow,
  bin) in bigger squares; pointing at one shows its name at once, and
  delete stands apart at the end (v0.0.114, BD-4)
- A card's title uses the whole card width; the card's buttons float over
  its top right corner while it is hovered or picked, and hide while the
  title is typed (v0.0.113, BD-3)
- Links on cards, lists and the board (v0.0.105, owner 2026-10-23, the
  gauntlet's "links on everything"). Right-click a card, a list header, the
  board's name or empty board space → "Add link…" / "Edit link…" /
  "Remove link"; or Ctrl+K on a focused card or list header, on the board's
  name, or with one card picked (otherwise Ctrl+K still searches). A small
  field takes the link: only http and https are kept (`domain/url.ts`; a
  typed "example.com" gets https://), anything else is refused with a short
  message. A small link icon after the title opens it in a new tab; a click
  on the card still does what it always did. Web addresses typed or pasted
  into a card's or list's title now show as links too. A card's right-click
  menu replaces the old "right-click toggles thots": "Show / Hide thots" is
  its first item. Saved with the board, undone, merged with other tabs,
  kept by copy, duplicate and backups; the gauntlet whiteboard and a
  linked Linkkit map show the same links.
- A click away saves what was typed, as Enter does, in every inline field
  (a new list or card, renaming a list, a card, the board): seen first on
  the window (`useClickAway`), so it is kept even where the press never
  blurs the field. An empty new list or card field just closes; Escape
  still cancels. A new list saved by a click away opens no card field.
  List header buttons carry fixed markers (`data-control`) for the
  gauntlet whiteboard (v0.0.104, owner 2026-10-21). On the whiteboard a
  card under the pointer gets its hover look and its buttons (marked
  `data-pointer-over`; the buttons carry `data-control` too), as here
  (v0.0.107, gauntlet speed session Part 5). A board widget copied on the
  whiteboard is a new board ("X (copy)"): `readWhiteboardBoard`,
  `writeWhiteboardBoard`, `deleteWhiteboardBoard` (v0.0.108, Part 6).
  On the whiteboard cards are picked and dragged by the whiteboard itself,
  also from one board to another: `moveWhiteboardCards` makes the move here
  (v0.0.109, gauntlet GT-6 step 1). A card dropped on the whiteboard's empty
  page leaves its board and lives on the whiteboard until it is dropped on a
  list again: `takeWhiteboardCards`, `putWhiteboardCards`, and
  `WhiteboardCard` draws one card on its own (v0.0.110, GT-6 step 2).
  The whiteboard also copies and deletes picked cards: `copyWhiteboardCards`
  hands over copies (new cards), `deleteWhiteboardCards` sends cards to the
  board's trash in one undo step (v0.0.111, GT-6 step 3).
- On the gauntlet whiteboard, Boardkit and Linkkit share one page: each
  tells the other of its own writes there (`store/storedHere.ts`,
  `app/whiteboard/bridge.ts`; the browser's `storage` event only reaches
  other tabs), so a card edited in a board shows at once in its linked map
  on the same page, and the other way round (gauntlet phase 3, v0.0.103).
- Lists and cards: add, rename, delete, inline editing
- Drag cards within and between lists, and drag whole lists; one drag is
  one undo step, and Esc puts the card back
- Colours, icons, custom colours and highlight borders per list and per card
- Undo/redo, auto-save, backup reminder plus automatic folder backup
  (its rules and engine have automated tests since 2026-10-16)
- Saves are written immediately when the page is hidden or reloaded,
  including text still being typed into an open field
- Multiple boards: switcher, new board from a layout, move/copy cards to
  another board
- Search across all boards (Ctrl/Cmd+K), keyboard shortcuts
- Divider and note cards; clickable links in the thots
- Light/dark/system theme; per-board background colour or image
- Card numbering that can continue across lists, be styled, or be hidden
- Check circles: turn them on for a list, then click a card's circle to
  give it a green check, a red X, or clear it (v0.0.91)
- Per list, cards can have pregame + postgame thots or just one (v0.0.92)
- Select part of a card title while editing it, right-click, and move
  that text into the thots (asks pregame or postgame when there are two;
  1 / 2 on the keyboard). One undo puts it back (v0.0.93)
- Multi-select cards with a selection bar
- Runs on previews of the gauntlet site too (for trying changes before
  they go live), with automatic backups off there (v0.0.95)
- Collapse a list to a thin strip; cards can still be dropped on it
- Deleted cards and lists go to the trash (up to 200 cards and 30 lists
  per board); when it is full, deleting asks first and names the oldest
  item it would erase for good, instead of erasing it silently. A restored
  card goes back between its old neighbours (at the end if both are gone)
- When the browser’s storage is full and a save fails, a banner says
  changes aren’t being saved and stays until they are, with “Back up
  now”, “Empty trash…” (asks first) and “Try again” (retries every save
  that failed, boards that aren’t open included; switching boards meanwhile
  is safe, since a board whose save failed reopens with its real
  content). A new board joins the saved list only once its own content
  is stored, so a failed first save never leaves the list naming nothing.
  While the banner shows, closing or reloading the tab asks first (the
  browser’s “Leave site?” prompt; not on mobile Safari).
  Moving a card or
  list to a board that can’t be saved now fails with a message instead of
  trashing the original, and a background picture that can’t be stored
  says so
- A board in the list whose content isn’t in storage at all (its save
  failed and the tab closed before a retry) is named as Boardkit opens;
  opening it shows the recovery notice, offering to restore it from a
  backup or continue with it empty, instead of an unexplained empty board
- A damaged saved board is repaired, its original kept aside, and a notice
  offers restoring it from the latest backup (named by date); add
  `?damage-test` to the address to try it on a throwaway board. Until it is
  answered, backups keep that board's last good version; others back up as usual
- Saved boards are version 2, ready for sharing with Linkkit: lists and
  cards keep a keep / maybe / cut decision, and each save
  counts up a revision number. Older saves open as before. A board saved
  by a newer Boardkit (this tab was open across a deploy) opens
  read-only with a "Reload" notice, instead of being offered up as
  unreadable and continued empty
- Two tabs open at once no longer overwrite each other: a change saved in
  one tab shows in the other at once, and a save first takes in what the
  other tab stored, keeping both tabs' changes. When both changed the same
  card, list or background, the other tab's version stays and a message
  names it. A board deleted in one tab leaves the other (it switches to
  another board and says so)
- Undo keeps working after another tab's (or Linkkit's) change: an undo
  puts back only what its own step changed, keeping what came in. If that
  card, list or background was also changed elsewhere since, the undo is
  refused ("Can't undo further: “Rent” was changed in another tab", or
  "in Linkkit or another tab" for a board linked to a map) and older
  steps go; what was already undone can still be redone. (v0.0.87 fixed
  undoing a move of a card another tab had since erased, which left the
  board pointing at a missing card; found by the new random stress test)
- A card or list with a keep / maybe / cut decision (set in Linkkit)
  shows a small grey badge (✓, ?, ✂). A cut card, and every card in a cut
  list, fades with a dashed edge, its colours kept; hovering brings it back
- Deleting a board linked to a Linkkit map names the map in the question
  (Linkkit keeps its copy as an ordinary tree; one in Linkkit's trash is
  named too), and says the map's deleted boxes, kept in this board's
  trash, go with it
- Runs at gauntlet-home.vercel.app/boardkit and on localhost. Any other
  address (the old boardkit-iota.vercel.app) shows only a "This app moved"
  page: a button to the new address and "Export everything saved here",
  a backup file to restore there. Nothing saved at the old address is
  changed or cleared (v0.0.88)
- A new address starts empty and offers "Restore all boards from a backup
  folder": the newest backup is loaded, every board and its pictures come
  back, and nothing already there is replaced
- A save keeps fields this version doesn't know (added by a newer
  Boardkit, or by Linkkit on the shared site): on the board, its lists
  and cards, and its trash entries. An older Boardkit tab still open can
  no longer drop them (2026-10-08)
- Embed mode for the gauntlet canvas (v0.0.94):
  `/boardkit/?embed=1&id=<board id>` shows that one board with no header
  (board switcher, theme, trash) and no version badge; the board's own
  toolbar (undo / redo, zoom, search of this board) stays, and editing
  works as usual. A frame never changes which board the app opens next
  and never opens, makes or deletes another board: a board that isn't
  there says "This board isn't here", one deleted while shown says "This
  board was deleted", and neither saves anything. Every notice still
  shows in a frame (without "Open …" for another board), plus a "Resume
  backups" strip when automatic backup is paused. Only one copy of
  Boardkit writes backups however many tabs and frames are open (a Web
  Lock), and it also backs up changes made in other tabs, frames and
  Linkkit. Frames talk to the canvas by `postMessage` (`domain/embed.ts`).
  Tested in `src/store/embed.test.ts`, `autoBackup.test.ts`, and end to
  end in Linkkit's `e2e/embed.e2e.ts`
- The gauntlet whiteboard can make a new board (its "+ New board"): an
  empty board named "Untitled", in this same storage, so it shows here
  like any other; it is renamed there by typing its name (v0.0.99)

## What's next

Planned work: `FEATURE_BACKLOG.md` (only there). Shipped: `BUILT.md`. Ideas: `IDEAS.md`.

- Linking with Linkkit (steps 20-27 in Linkkit's PROJECT.md) is done:
  the last, step 27 (undo that survives another tab's or Linkkit's
  change), shipped in v0.0.86
- Gauntlet: a canvas of live app pieces. Embed mode is done (phase 3);
  the canvas itself is next, in the gauntlet repo (`GAUNTLET-PLAN.md`)

## Open problems

- None right now.
