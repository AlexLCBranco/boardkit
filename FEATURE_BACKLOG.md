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
