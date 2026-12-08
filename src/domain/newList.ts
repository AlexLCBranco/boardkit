import type { List, ListId } from "./types";

/**
 * A brand-new list, as the app makes one: on "Add a list" and on a new
 * board's starter lists.
 *
 * It starts with its card numbers hidden (BD-5; owner, 2026-11-12: numbering
 * is an extra, "with the default smaller"). One click in Customise, "1 2 3",
 * brings them back. This is only where a list *starts*: a saved list with no
 * `numbersHidden` still shows its numbers, so lists made before this keep
 * what they had, and a copy of a list keeps what its original has.
 */
export function newList(id: ListId, title: string): List {
  return { id, title, numbersHidden: true };
}
