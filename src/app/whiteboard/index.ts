// First, before anything loads the board store (see prepare.ts).
import "./prepare";

/**
 * What the gauntlet whiteboard imports from BoardKit: a board as a
 * whiteboard object, drawn and edited by BoardKit's own components. See
 * `WhiteboardBoard.tsx`.
 */
export { WhiteboardBoard, type WhiteboardBoardProps } from "./WhiteboardBoard";
export { SaveFailedBanner } from "./SaveFailedBanner";
export { onBoardHistory, redoBoard, undoBoard } from "./history";
export { copyWhiteboardCards, deleteWhiteboardCards, moveWhiteboardCards, putWhiteboardCards, readWhiteboardCards, takeWhiteboardCards, whiteboardListRoom, type WhiteboardCardMove } from "./cards";
export { WhiteboardCard } from "./WhiteboardCard";
export { keyStoredElsewhere, onWroteHere } from "./bridge";
export { createWhiteboardBoard, deleteEmptyWhiteboardBoard, deleteWhiteboardBoard, flushBoard, readWhiteboardBoard, renameWhiteboardBoard, writeWhiteboardBoard, type WhiteboardBoardRecord } from "../../store/boardStore";
export { useThemeStore } from "../../store/themeStore";
// The colours the bar over selected words in a title offers first (BD-11,
// for gauntlet GT-52): call `setStyleBarColors(["#1e90ff", "#222222", ...])`
// with hexes (or BoardKit's 8 colour names) to show the whiteboard's own
// colours there instead of BoardKit's 8; `null` goes back to the 8. The bar
// always also has "Pick any colour" and this browser's recent colours.
// Whatever colour words get is saved in the board as a `#rrggbb` hex (or a
// name of the 8), in `titleFmt` segments `[text, { c: "#1e90ff" }]`.
export { setStyleBarColors } from "../../store/styleBarColorsStore";
export { useSelectionStore } from "../../store/selectionStore";
export { setWhiteboardItemUrl, useWhiteboardBoardUrl, whiteboardItemUrl, type WhiteboardLinkTarget } from "./links";
export { checkUrl } from "../../domain/url";
export { readWidgetRef, widgetRefUrl, type WidgetRef } from "../../domain/widgetRef";
export { IconSprite } from "../../components/IconSprite";
export { Toaster } from "../../components/ui/sonner";
