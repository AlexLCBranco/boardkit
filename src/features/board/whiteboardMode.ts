import { createContext, useContext } from "react";

/**
 * True for a board on the gauntlet whiteboard (`app/whiteboard/`), where a
 * few things differ: slim "+" buttons instead of "+ Add a card", the count at
 * the end of a list's header, lists as tall as their cards. False in
 * Boardkit itself.
 */
export const WhiteboardModeContext = createContext(false);

export const useWhiteboardMode = () => useContext(WhiteboardModeContext);
