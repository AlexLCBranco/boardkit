# Smaller windows: what each page gives up (BD-12)

The rules and the order in which a page gives way are CalendarKit's
([its docs/NARROW.md](https://github.com/AlexLCBranco/calendarkit/blob/main/docs/NARROW.md)):
empty space first, then secondary things, then columns. BoardKit has no separate public version, so it fits the
screens the owner uses (owner, 2026-12-31). The board inside the gauntlet's whiteboard is sized there.

## The sizes

| Window | Width | Heights checked |
|---|---|---|
| the small monitor, whole | 1280 | 890, 650 |
| between the two | 1366, 1536 | 890 |
| half of the big screen | 960 | 870, 650 |
| half of the small screen | 640 | 870, 650 |
| the big window | 1900 | 870 |

At each: the page never scrolls sideways (the board does, that is how it works), no text is over other text or cut
without "…", the header is two lines at most, every control can be reached, and the version covers nothing.

## What each page drops

| Page | Small monitor (1280) | Half a big screen (960) | Half a small screen (640) |
|---|---|---|---|
| Header | nothing | nothing | a long board name takes two lines; what is past them is "…" |
| Board | four lists side by side, the rest by scrolling | three lists | two lists |
| Search | nothing because of the window; a long board or list name ends in "…" so the card always shows | the same | the same |
| Notices | nothing | the buttons go under the text | the same |
| Every menu, panel and dialog | nothing | nothing | nothing |

In a low window (650) a panel or dialog taller than the window scrolls inside itself.

## The check

`e2e/narrow.e2e.ts` opens every page below at every size above and lists what does not fit (`e2e/fit.ts`). A new page,
menu or panel goes on its list. `NARROW_SHOTS=<folder>` saves a picture of each.

## Each page at 1280 x 890

The board is made up for the test, with titles longer than usual on purpose.

### The board

![The board](narrow/board.jpg)

### The board, scrolled to its right end

![The board, scrolled to its right end](narrow/board-right-end.jpg)

### A long list, scrolled to its end

![A long list, scrolled to its end](narrow/board-list-scrolled-down.jpg)

### Renaming the board

![Renaming the board](narrow/board-renaming.jpg)

### The board menu

![The board menu](narrow/board-menu.jpg)

### The theme menu

![The theme menu](narrow/theme-menu.jpg)

### Background

![Background](narrow/background.jpg)

### The board's link

![The board's link](narrow/board-link.jpg)

### New board

![New board](narrow/new-board.jpg)

### Delete this board

![Delete this board](narrow/delete-board.jpg)

### Recently deleted

![Recently deleted](narrow/trash.jpg)

### Search

![Search](narrow/search.jpg)

### Shortcuts

![Shortcuts](narrow/shortcuts.jpg)

### Save board

![Save board](narrow/save-board.jpg)

### Customise a list

![Customise a list](narrow/customise-list.jpg)

### A list's menu

![A list's menu](narrow/list-menu.jpg)

### Customise a card

![Customise a card](narrow/customise-card.jpg)

### A card's menu

![A card's menu](narrow/card-menu.jpg)

### A card with its thots open

![A card with its thots open](narrow/card-thots-open.jpg)

### Colour some words of a title

![Colour some words of a title](narrow/style-words.jpg)

### Cards picked

![Cards picked](narrow/cards-picked.jpg)

### First visit

![First visit](narrow/first-visit.jpg)

### A damaged board

![A damaged board](narrow/damaged-board.jpg)

### "This app moved"

!["This app moved"](narrow/moved.jpg)
