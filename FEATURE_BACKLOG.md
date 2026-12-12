# Feature backlog — boardkit

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Specs are written here from Claude chat. Item IDs are BD-1 and up: a new item takes the highest BD number written anywhere in this file (its Dropped line too) or in BUILT.md, plus 1, so no number is skipped (never reused; BD is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

Dropped: BD-2 (the number was skipped on 2026-12-07 and was never an item)

## Ready

All six below: from Claude's pass over the live app (gauntlet-home.vercel.app/boardkit, v0.0.112) on 2026-12-07; the
owner said "add all those in". They are about the Boardkit site; the whiteboard look must not get worse. Usability
and a fluid drag come first: no change here may slow the drag.

### BD-9 — The name is written "BoardKit"
**In short:** Everywhere the app shows its own name it reads "BoardKit", and it writes "LinkKit" the same way.
**Batch:** A
From the owner, 2026-12-10 and 2026-12-11: "should be written like BacklogKit low caps feels stupid", "that should be a
standard for all apps", and "anything with kit should have the K of kit in caps".
Today: the browser tab and the app's texts say "Boardkit" and "Linkkit".
- Every text the owner reads (browser tab, header, buttons, messages, help, errors) says "BoardKit" and "LinkKit", and
  any other of his apps named there gets its capital K too.
- Nothing in addresses, file names, the repo name, package names or storage keys (`boardkit:…`) changes.
**Tests:** unit or e2e: the tab title reads "BoardKit"; a search of the built page's visible text finds no "Boardkit" and
no "Linkkit".

### BD-10 — Colour or style only the words you selected in a card or a list title
**In short:** Select a few words in a card or a list's title and make just those red, bold and so on.
From the owner, 2026-12-10 and 2026-12-12, for gauntlet GT-52: "not just the full text but like a portion of the text
that i select with the cursor". Today a card's text and a list's title are plain text, so they cannot hold coloured words.
- While typing in a card or a list title, selecting part of the text shows a small bar above it: colour (the board's
  colours), bold, italic, underline, strikethrough, highlight. It changes only the selected part.
- Saved with the board; old boards open unchanged (a plain title reads as before); copy / paste of a card keeps it;
  undo takes one change back. The board on the whiteboard (the gauntlet) draws the styled words the same way.
- Searching, sorting and anything else that reads a title still read its plain words.
**Tests:** e2e: colour two words of a card, reload → still coloured, the rest untouched; the same in a list title; copy /
paste keeps it; undo; a board saved before this item opens unchanged.
