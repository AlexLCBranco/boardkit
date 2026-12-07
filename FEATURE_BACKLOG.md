# Feature backlog — boardkit

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Specs are written here from Claude chat. Item IDs are BD-1, BD-2, ... (never reused; BD is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

## Ready

All six below: from Claude's pass over the live app (gauntlet-home.vercel.app/boardkit, v0.0.112) on 2026-12-07; the
owner said "add all those in". They are about the Boardkit site; the whiteboard look must not get worse. Usability
and a fluid drag come first: no change here may slow the drag.

### BD-3 — Card titles use the whole card width
**In short:** A card's title runs the full width of the card instead of wrapping at half of it.
**Batch:** A

Today the right half of every card is kept empty for the four buttons that only show on hover, so "Sketch the card
grid" takes two lines and a ten-word title takes three.
- The title uses the full width (less the number column when shown). The hover buttons float over the card's top
  right corner on a small solid background, only while the card is hovered or selected; they reserve no space.
- Editing a title uses the same full width. The thots box is unchanged.
- Tests: e2e that a title that fits in one line at full width is one line; that the buttons still show on hover and
  work; copy as image shows no buttons.

### BD-4 — Card hover buttons say what they are
**In short:** The four small grey icons on a hovered card become easy to tell apart.
**Batch:** A

Today only the × is recognisable; the other three are tiny grey marks.
- Each button gets a clearer icon, a larger click area and a plain-words tooltip that shows fast; delete keeps its
  place last and apart from the others.
- Tests: e2e that each button has a name and a tooltip; unit / snapshot as the repo does for icons.

### BD-5 — Card numbers hidden by default
**In short:** New lists start without the number column; turning it on stays one click in Customise.
**Batch:** A

Owner, 2026-11-12: numbering and card size configurable, "with the default smaller".
- A new list starts with Numbers: Hidden. Lists that exist keep what they have.
- Tests: unit for the new default; e2e that a new list shows no numbers and that 1 2 3 brings them back.

### BD-6 — List header: title and count, the rest on hover, delete in a "⋯" menu
**In short:** A list's header shows its title and count; its controls appear on hover and delete moves into a menu.
**Batch:** B

Today five unnamed icons are always on show (collapse, thots, copy as image, customise, delete) and the delete × is
one click away, next to Customise. The owner asked for the same on the whiteboard on 2026-10-20.
- Always visible: title and the count pill (he likes the pill as it is). On hover or when the list is selected:
  collapse, thots, copy as image, customise, and a "⋯" menu that holds Delete list. Nothing moves when they appear.
- Every control has a plain-words tooltip. Undo always brings a deleted list back, as today.
- Tests: e2e for hidden / shown on hover, delete through the menu, undo restores.

### BD-7 — Undo and redo look usable when they are
**In short:** The undo and redo arrows are clearly lit when there is something to undo or redo, and dim only when not.
**Batch:** B

Today, right after adding a card, the undo arrow is still almost invisible, the same as when disabled.
- Enabled: full-contrast icon like the other toolbar buttons. Disabled: dim. Tooltip names the step ("Undo: add card").
- Tests: e2e that the button's state and look change after an edit and after undoing it.

### BD-8 — The dot beside the board name says what it means
**In short:** The small orange dot next to the board's name explains itself.
**Batch:** B

Today the dot has no label; its meaning has to be guessed.
- First find out in the code what the dot means and put it in the report. Then give it a tooltip in plain words and,
  if it marks something he should act on (for example "not saved to a file yet"), a click that does that action.
  If it marks nothing useful, remove it.
- Tests: e2e for the tooltip and the click (or that it is gone).
