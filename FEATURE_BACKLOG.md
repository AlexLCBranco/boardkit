# Feature backlog — boardkit

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Specs are written here from Claude chat. Item IDs are BD-1 and up: a new item takes the highest BD number written anywhere in this file (its Dropped line too) or in BUILT.md, plus 1, so no number is skipped (never reused; BD is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

Dropped: BD-2 (the number was skipped on 2026-12-07 and was never an item)

## Ready

### BD-11 — Selected words can take any colour, not only the board's 8
**In short:** When you colour a few selected words in a card or a list title, you can pick any colour (your own colours too), not just the board's 8.
**Batch:** A

From the owner, 2026-12-16, answering gauntlet GT-52: "BoardKit item first: cards and list titles must accept any
colour (whiteboard's colours, dark ones, custom) plus highlight, not just the 8." gauntlet GT-52 waits for this item.

- Today (BD-10, v0.0.120) a selected-words colour is saved only when it is one of the 8 palette colours
  (`src/domain/styledText.ts`, `PaletteColor`); anything else is dropped on load. Make it also keep a hex colour, the
  same kind card and list colours already use (`HexColor`, `src/domain/colors.ts`): on save and load, copy / paste,
  duplicate and export.
- BoardKit's own bar: the 8 colours as today, plus the custom-colour picker and the recent colours that card and list
  colours already have. No new look.
- For the whiteboard: the packaged board lets the app it sits in give the colours the bar shows (gauntlet's GT-40
  bar has the whiteboard's colours, the dark ones and the owner's own). How it is passed in is the builder's call;
  write it in the package's notes so GT-52 can use it.
- Highlight stays as BD-10 built it. Links inside card text are not part of this item.
- Old boards open unchanged. A saved colour that is neither one of the 8 nor a valid hex is dropped, as today.
- The drag must not get slower.
- Tests: unit tests for a hex colour surviving save / load / copy; one e2e that picks a custom colour for selected
  words and reloads.
