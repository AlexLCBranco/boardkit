# Boardkit — Work in progress

> **History.** Planned work: `FEATURE_BACKLOG.md`. Shipped: `BUILT.md`. Ideas: `IDEAS.md`. Only the
> "In flight" claim table below is still live (so Claude and Codex don't edit the same files).

What is queued, what is in flight, and what is deliberately not being built.

The milestone roadmap that built the project's first version is retired — it
was scaffolding for getting from nothing to a working base, and that job is
done. The record of what was built and why now lives in
[`ARCHITECTURE.md`](./ARCHITECTURE.md).

Two agents work in this repo: **Claude** and **Codex**. Put your name in the
Owner column before starting an item, so both agents do not land in the same
files.

## In flight

| Item | Owner |
|------|-------|
| Batch B: BD-6, BD-7, BD-8 (list header `features/board/ListColumn.*`, `UndoRedoControls.*`, the backup dot in `BoardSwitcher.*` / `BackupMenuItems.*`, `e2e/`) | Claude |
| _nothing_ (v0.0.105, done: links on cards, lists and the board, set from a right-click menu or Ctrl+K, opened from a link icon (`domain/url.ts`, `features/board/links.tsx`, `app/whiteboard/links.ts`). v0.0.102: a new list confirmed with Enter opens its "Add a card" field at once (Boardkit and the whiteboard; `store/cardFieldStore.ts`, Composer `openNow`/`closeAfterSubmit`); an empty Enter there closes it. v0.0.101: the whiteboard board widget after the owner's hand test: "+ Add a card" a faint full-width row inside the list at its bottom, "+ Add a list" a ghost column beside the last list, the list header's count at its right end. v0.0.100: the gauntlet whiteboard's phase 2.5 polish, whiteboard mode only (`features/board/whiteboardMode.ts`, `app/whiteboard/`): add buttons carry `data-add` markers (also in Boardkit itself, nothing else changes there); on the whiteboard slim "+" add buttons, list header controls on hover, a "⋯" list menu with Delete list…, lists as tall as their content, a save-failed banner (`SaveFailedBanner`), per-board undo kept across edits for the page's one undo (`app/whiteboard/history.ts`), `deleteEmptyWhiteboardBoard`. v0.0.99: the gauntlet whiteboard makes and renames boards without opening them, its "New board": `createWhiteboardBoard`, `renameWhiteboardBoard` in `store/boardStore.ts`, exported from `app/whiteboard/`. v0.0.98: deleting a board linked to a Linkkit map names that map after the board as it is now, from `boardkit:registry`, since Linkkit's own copy keeps an old board name until the map is next edited there; `store/linkedMap.ts`. Earlier: embed mode for the gauntlet canvas, v0.0.94) | — |

## Queued

From a code review of the milestone-9 codebase. Order is by severity, not by
effort.

1. ~~**Card numbering is quadratic.**~~ Done in v0.0.53, alongside continued
   numbering: each list is numbered in one pass (`useCardNumbers`) and each
   card gets its number as a prop. Kept here so the item numbers below, which
   other docs cite, stay stable.

2. ~~**A cross-list drag is not atomic.**~~ Done in v0.0.65: a card drag
   snapshots `cardOrder` on start, previews list crossings without history,
   and settles into one undo step on drop or rolls back on Esc. See
   `domain/cardDrag.ts` and ARCHITECTURE.md.

3. ~~**Tests.**~~ Done in v0.0.87. Vitest (`npm test`) covers the drag
   transaction, loading and repairing a saved board, undo (also after
   another tab's change), ordering and numbering. `domain/stress.test.ts`
   runs 300 seeded random edit sequences through edits, two-tab merges,
   undo and redo, and checks every board would load without repair; raise
   its seed count to hunt harder (20,000 passed when it was added).

4. ~~**Pending saves are not flushed on page hide.**~~ Done in `0e1438c`:
   board and registry saves are written immediately on `pagehide` and when
   the tab is hidden (`visibilitychange`), not `beforeunload`, which mobile
   Safari never fires. See the end of `store/boardStore.ts`. Since v0.0.68
   a text field still open when the page hides hands its draft to the
   store first (`components/InlineEditable.tsx`): a reload never blurs it.

5. ~~**Persistence validation is shallow, and fails destructively.**~~ Done
   in v0.0.67: damaged boards are repaired (`domain/repair.ts`), the
   original is set aside under `boardkit:damaged:<id>`, and a notice offers
   restoring from the latest backup. See ARCHITECTURE.md. Original note:
   `domain/persistence.ts` checks only that four containers exist; it does
   not validate entities, ids, or references. The important half is the
   failure mode: invalid data returns `null`, which silently replaces the
   user's board with a fresh one. Fix toward *repair*, not stricter
   rejection — drop `cardOrder` ids with no matching card, drop `listOrder`
   ids with no list, synthesise a missing `cardOrder[listId]` as `[]` — and
   reject only genuinely unsalvageable structure.

6. ~~**Unused shadcn components.**~~ Done in v0.0.112 (BD-1): 49 unused files, `hooks/use-mobile.ts` and 8
   packages removed; 12 components stay. The note below is history. 62 files in `src/components/ui/`; only
   `dropdown-menu` is imported by app code (`BoardSwitcher.tsx`). Worth
   noting the payoff is smaller than it looks: Rollup already tree-shakes the
   unimported ones out of the JS bundle, so this is a CSS-weight and
   lint-noise cleanup (Tailwind v4 scans source files for class names), not a
   402 KB JS saving. Removing the files does not shrink `node_modules` unless
   the Radix packages are pruned from `package.json` too. Lowest priority.

## Not being built

Hard scope boundaries live in [`CLAUDE.md`](./CLAUDE.md) and are not
negotiable here.

The un-started ones (filtering the board, a command palette, touch refinement, reordering the board
list by hand) moved to `IDEAS.md` (I-1 to I-4) on 2026-11-15.
