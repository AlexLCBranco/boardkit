import { takeStoredElsewhere } from "../../store/boardStore";
import { onWroteHere } from "../../store/storedHere";

/**
 * The gauntlet whiteboard shows BoardKit's boards and LinkKit's maps on one
 * page. The browser's `storage` event tells only OTHER tabs of a write, so
 * the two apps on that page tell each other here: the whiteboard passes
 * LinkKit's writes in (`keyStoredElsewhere`, as if another tab had made
 * them: a map linked to a board writes that board), and BoardKit's own
 * writes out (`onWroteHere`).
 */

type KeyListener = (key: string) => void;

const fromLinkKit = new Set<KeyListener>();

/** LinkKit, on this page, stored (or removed: `removed`) storage key `key`:
    taken in as another tab's write, and shown. */
export function keyStoredElsewhere(key: string, removed = false): void {
  takeStoredElsewhere(key, removed);
  for (const listener of [...fromLinkKit]) listener(key);
}

/** Calls `listener` with each key LinkKit stored on this page. Returns a
    stop function. */
export function onLinkKitStored(listener: KeyListener): () => void {
  fromLinkKit.add(listener);
  return () => fromLinkKit.delete(listener);
}

export { onWroteHere };
