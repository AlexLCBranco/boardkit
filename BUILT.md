# Built — boardkit

Shipped work only, newest first. Planned work is in `FEATURE_BACKLOG.md`, never here.
Entries dated before 2026-11-16 were backfilled from the git commit messages (data, docs, test-only, merge and
spec commits left out). New entries name their backlog ID (see CLAUDE.md, "Feature backlog, built list and ideas").

## 2027-01-01
- BD-12 — Smaller screens and split screen (v0.0.122)
  Every page fits your 1280 x 1024 monitor and half a screen: the version number has its own corner and covers nothing, the bar over picked cards stays on one line, search results always show the card, and a very long board name stops at two lines.

## 2026-12-23

### Internal
- Full checks that wait stand in line, first come first served; a session the build runner started goes first (`scripts/full-check.mjs`, backlogkit BL-77)
- Only one full check runs on the PC at a time: a second one waits its turn (`scripts/full-check.mjs`, backlogkit BL-76)

## 2026-12-22

### Internal
- Saving the backlog, ideas and reports no longer uses up one of Vercel's 100 deployments a day (backlogkit BL-74)
  Checked live: the push with this change made exactly one deployment; this line was then saved in a push of its own, to check that it makes none.

## 2026-12-16
- BD-11 — Selected words can take any colour, not only the board's 8 (v0.0.121)
  The bar over selected words in a card or list title now has a "+" to pick any colour, and your recent colours sit beside it.

## 2026-12-15
- BD-10 — Colour or style only the words you selected in a card or a list title (v0.0.120)
  Select a few words while typing a card or list title and a small bar over them makes just those red (or any board colour), bold, slanted, underlined, crossed out or highlighted.
- BD-9 — The name is written "BoardKit" (v0.0.119)
  The browser tab, messages and help now say "BoardKit" and "LinkKit", with a capital K.

## 2026-12-08
- BD-8 — The dot beside the board name says what it means (v0.0.118)
  The orange dot next to the board's name now explains itself when you point at it ("Your boards have no backup yet. Click to save one."), and a click does what it asks.
- BD-7 — Undo and redo look usable when they are (v0.0.117)
  The undo and redo arrows are bright when there is something to undo or redo and faint when there is not; pointing at one names the step, like "Undo: add card".
- BD-6 — List header: title and count, the rest on hover, delete in a "⋯" menu (v0.0.116)
  A list's header now shows only its title and count; its five buttons appear when you point at the header, each with a name that shows at once, and Delete list is inside the "⋯" menu.
- BD-5 — Card numbers hidden by default (v0.0.115)
  A new list starts without the number column; Customise, then "1 2 3", brings it back. Lists you already have keep their numbers.
- BD-4 — Card hover buttons say what they are (v0.0.114)
  The four buttons on a hovered card are now clear pictures (note, palette, arrow, bin), bigger to click, each with a name that shows at once; the bin stands apart at the end.
- BD-3 — Card titles use the whole card width (v0.0.113)
  A card's title now runs the full width of the card; its four buttons float over the top right corner only while the card is hovered or picked.

### Internal
- test: the list tooltip check waits for a tooltip that is still fading (it failed in the full run, never in the app)

## 2026-12-07
- BD-1 — Remove unused shadcn components (v0.0.112)
  Nothing changes on screen: leftover unused code is removed, so the page's style file is less than half the size.

## 2026-12-06
- Whiteboard cards are copied and deleted by the gauntlet (v0.0.111)
  Nothing changes on screen in Boardkit: on the gauntlet whiteboard a picked card can now be copied (the copy is a new card) and deleted (it goes to the board's trash).

## 2026-11-24
### Internal
- docs: new "Blocked" rule in CLAUDE.md: a Blocked line that only waits for other items unblocks itself at the next build; a question needs a "?" and still waits for the owner

## 2026-11-21
- Whiteboard cards outside every list: the gauntlet takes a card off a board and puts it back (v0.0.110)
  Nothing changes on screen in Boardkit: on the gauntlet whiteboard a card can now be dropped on the empty page (it leaves its board) and dropped on a list again.
- Whiteboard card moves: the gauntlet picks and drags cards itself (v0.0.109)
  Nothing changes on screen in Boardkit: the gauntlet whiteboard can now move cards inside a board and from one board to another.

## 2026-11-14
- Whiteboard copies: read, write and delete a whole board for the gauntlet (v0.0.108)
- On the gauntlet whiteboard a card under the pointer gets its hover look and its buttons (v0.0.107)

## 2026-11-05
- Whiteboard list widgets and Ctrl+C for the whiteboard (v0.0.106)

## 2026-10-23
- Links on cards, lists and the board (v0.0.105)
- PLAN: claim links on boards, lists and cards (Claude)

## 2026-10-21
- CLAUDE.md: tests and scripts run headless and leave no window open
- A click away saves what was typed, as Enter does; empty new fields just close; list header controls get data-control markers (v0.0.104)
- Whiteboard: Boardkit and Linkkit on one page hear each other's writes (v0.0.103)
- A new list confirmed with Enter opens its Add a card field at once (v0.0.102)
- Whiteboard mode: card + as a row inside the list, list + as a ghost column, header count at the right end (v0.0.101)
- CI: lint, unit tests and build on every push
- Whiteboard mode, gauntlet phase 2.5 (v0.0.100)

## 2026-10-20
- Whiteboard can create and rename a board without opening it (v0.0.99)
- PLAN.md: claim whiteboard New board (Claude)

## 2026-10-19
- Delete-board question names a linked map after the board as it is now
- Whiteboard: no panel or board background behind the lists
- Fix the crash on a card dropped at another list's top edge, and save that move
- A dragged card crosses lists at most once per pointer position
- Card drags cross only into the list under the pointer
- Whiteboard: mark the lifted copy while a card or list is dragged (data-boardkit-lifted)
- Fix: save a card dragged into another list when the drop changes nothing more
- Save a card dragged into another list when the drop changes nothing more
- Whiteboard: resizing and fitting a list work inside a scaled board, and reach only that board's lists
- Whiteboard: cards and lists drag correctly inside a scaled board
- Whiteboard entry: a board drawn and edited by Boardkit's own components on the gauntlet whiteboard
- Run on previews of the gauntlet site, without automatic backups

## 2026-10-18
- Add embed mode for the gauntlet canvas: ?embed=1&id=<board id>
- PLAN.md: claim embed mode for the gauntlet canvas (Claude)

## 2026-10-17
- Move selected title text into a thots box from a right-click menu
- Let a list choose one thots box or two per card
- Show a red check mark as an X, not a red tick
- Add check circles to lists: green or red check per card

## 2026-10-16
- Add tests for automatic backup

## 2026-10-11
- Patch vulnerable build-time deps; mark shadcn as dev-only

## 2026-10-09
- Restore a trashed card to its old place, not the end of the list
- Add AGENTS.md pointing agents at CLAUDE.md
- Add testing policy to CLAUDE.md

## 2026-10-08
- Keep fields this build doesn't know on the board and its trash entries

## 2026-10-07
- Show a "moved" notice at old addresses
- Fix undo of a card erased in another tab; add stress tests
- Keep undo working after another tab's or Linkkit's change
- Name the linked Linkkit map when deleting a board
- Show keep / maybe / cut badges on cards and lists
- Save boards as version 2 and open newer versions read-only

## 2026-10-06
- Ask before leaving the page while saves are failing
- List a board in the saved list only once its content is stored
- Name boards whose content is missing instead of opening them empty
- Make "Try again" retry every failed save, not just the open board
- Show a banner while saving fails, and catch image saves storage refused
- ARCHITECTURE.md: put the trash-caps note under 'Since milestone 9'
- Raise trash caps and warn before a full trash erases anything
- Serve /boardkit/ with a trailing slash on the app's own address
- Serve Boardkit under /boardkit and restore all boards at a new address
- Hold back only a damaged board in automatic backups
- Keep a single damage-test board, reopening it if still damaged
- Say when no backup has a damaged board, and let ?damage-test reuse its board
- Remove a deleted board's set-aside damaged copies
- Add ?damage-test to try the recovery notice on a throwaway board
- Make the damaged-board notice say what each choice does
- Bump to v0.0.68 and note the open-field save in the docs
- Save an open text field's draft when the page hides

## 2026-09-29
- Repair damaged boards instead of replacing them
- Collapse a list to a thin strip
- Mark the page-hide save flush as done in the docs
- Make a card drag one undo step, and roll it back on Esc

## 2026-09-28
- Move the continue-numbering toggle into the list panel
- Line up a list's first card number with the rest
- Add PROJECT.md, a short snapshot of the project for Claude chat

## 2026-09-23
- Keep pointer presses inside a field being edited
- Add a reset-to-default button to the selection bar
- Let a list hide its card numbers
- Highlight every selected card at once
- Let a card wear a highlight border
- Let lists and cards style their numbers
- Give card numbers their own gutter strip
- Show the number range on the list a numbering run starts from
- Show a continuing list's number range in its count pill
- Let a list continue the previous list's card numbering
- Claim continued list numbering in PLAN.md

## 2026-09-19
- Keep the add-card field in view while adding cards
- Keep popovers on screen near the viewport edge
- Add per-board background images with a dimming slider
- Add a per-board background colour
- Add a light theme with a Dark / Light / System switch
- Allow blank card and list titles
- Let custom colours be removed from the saved list
- Stop the customise panel's drags from moving its card
- Add custom colours beyond the palette
- Add search across all boards (Ctrl/Cmd+K)
- Add a keyboard shortcut system and the first batch of shortcuts
- Let the user cancel a paste
- Stop the first card's selection ring being clipped
- Add marquee selection with copy and paste of cards
- Add clickable links in pregame and postgame thots
- Add automatic backup to a chosen folder (Chrome/Edge)
- Add a backup reminder to the board menu
- Reorder card hover buttons: thots, colour, move, delete
- Add move/copy of a card or list to another board
- Add "New board from these lists" to the board switcher
- Add approved feature plans and a plans index
- Add a standalone plan for moving cards and lists between boards
- Cap each list at 50 cards
- Cap lists at 50 cards in the project priorities
- Ask for a name when creating a new board

## 2026-09-18
- Add Save dialog: download the whole board as a PNG or PDF
- Fix boards vanishing from the list when switching boards
- Save a new board to storage immediately on creation
- Add Duplicate list via right-click on the list header
- Add Delete board, list boards newest-first
- Fix type error in backup import
- Add export and import of all boards as a JSON backup file
- Add a Duplicate board action to the board switcher
- Add a toolbar button to copy the whole board as an image
- Restore the horizontal scrollbar when lists overflow the board

## 2026-09-17
- Fix zoom control not reducing scrollable board width
- Revert copy-list-as-image to the v0.0.16 behaviour
- Fix blank output when copying a list as an image
- Capture a list's full height when copying it as an image
- Add a button to copy a list as a high-resolution image

## 2026-09-16
- Add Excalidraw-style zoom control to the board canvas
- Style native scrollbars to match the dark theme

## 2026-09-15
- Recolor card description background to match the card surface
- Preserve manual line breaks in committed inline-editable text

## 2026-09-14
- Document list-resizing gestures in the shortcuts dialog
- Add Shift-modifier to make every list match one width exactly
- Hold Alt to resize or auto-fit every list at once
- Double-click a list's resize handle to auto-fit its cards
- Replace list-width presets with an Excalidraw-style drag handle
- Add a per-list width option for longer card lines
- Trash deleted lists as a whole, not just their cards
- Lower the trash cap to 20 cards
- Trash a list's cards too when the list is deleted
- Move deleted cards to a trash instead of erasing them
- Switch version badge to semver instead of a raw commit SHA
- Show build version so a deployed bug fix is verifiable at a glance
- Make Enter commit a description like it already does a title
- Stop spacebar from being hijacked into a drag while editing text

## 2026-09-13
- Confirm before deleting a list
- Tint the whole column with its list colour, and let it override cards
- Add accent outline to card hover state
- Retire the milestone workflow for a live work queue
- Flush pending persistence saves on page hide
- Add a keyboard shortcuts reference dialog
- Make right-click toggle the thots section instead of open-only
- Collapse per-card thots into hover/right-click controls, add bulk toggle

## 2026-09-11
- Milestone 9: shadcn/ui, card rework, and multi-board support
- Milestone 8: persistence and undo/redo
- Milestone 7: customisation
- Milestone 6: motion and performance pass
- Milestone 5: drag across lists, reorder lists
- Milestone 4: drag and drop within a list
- Milestone 3: mutations and instant editing
- Add the session-opening ritual to PLAN.md
- Milestone 2: domain model, normalised store, seed data rendering
- Document the one-commit-per-milestone rule in CLAUDE.md
- Milestone 1: project foundation
