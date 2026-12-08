import type { HistoryEntry } from "./history";
import type { BoardState, Card, List } from "./types";

/**
 * A step's name in plain words, for the undo and redo buttons' tooltips:
 * "add card", "rename list", "delete 3 cards".
 *
 * Worked out from what the step changed, not written down by each action.
 * A step already holds the slices it touched, before and after
 * (`domain/history.ts`), and those say enough: a longer `listOrder` is a new
 * list, a card whose `title` differs was renamed. So the dozens of store
 * actions need no label each, and a new action gets a sensible name (or the
 * fallback) without anyone remembering to give it one.
 *
 * The same words serve undo and redo: the button adds "Undo: " or "Redo: ".
 */
export function describeStep(entry: HistoryEntry): string {
  const known = labels.get(entry);
  if (known !== undefined) return known;
  const label = describe(entry);
  labels.set(entry, label);
  return label;
}

/** A step never changes once made, so its name is worked out once. */
const labels = new WeakMap<HistoryEntry, string>();

const FALLBACK = "last change";

function describe({ before, after }: HistoryEntry): string {
  if (before.listOrder && after.listOrder) {
    const more = after.listOrder.length - before.listOrder.length;
    if (more > 0) return after.trashedLists ? "bring back list" : "add list";
    if (more < 0) return after.trashedLists ? "delete list" : "move list away";
    return "move list";
  }
  if (before.cardOrder && after.cardOrder) {
    const more = cardsIn(after.cardOrder) - cardsIn(before.cardOrder);
    if (more > 0) return `${after.trash ? "bring back" : "add"} ${countCards(more)}`;
    if (more < 0) return `${after.trash ? "delete" : "move away"} ${countCards(-more)}`;
    return "move card";
  }
  if (after.trash || after.trashedLists) return "empty trash";
  if (before.cards && after.cards) {
    const changed = changedFields(before.cards, after.cards);
    if (changed.count !== 1) return changed.count > 1 ? `change ${changed.count} cards` : FALLBACK;
    return cardChange(changed.fields);
  }
  if (before.lists && after.lists) {
    const changed = changedFields(before.lists, after.lists);
    if (changed.count === 0) return FALLBACK;
    return listChange(changed.fields, changed.count);
  }
  if ("background" in after) return "change background";
  if ("url" in after) return "change board link";
  return FALLBACK;
}

function cardsIn(order: BoardState["cardOrder"]): number {
  return Object.values(order).reduce((total, ids) => total + ids.length, 0);
}

function countCards(count: number): string {
  return count === 1 ? "card" : `${count} cards`;
}

/** How many items differ between two tables, and every field that differs
    in any of them. An item in only one table counts, with no fields. */
function changedFields<T extends object>(
  before: Readonly<Record<string, T>>,
  after: Readonly<Record<string, T>>,
): { count: number; fields: ReadonlySet<string> } {
  const fields = new Set<string>();
  let count = 0;
  for (const id of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const was = before[id] as Record<string, unknown> | undefined;
    const is = after[id] as Record<string, unknown> | undefined;
    if (was === is) continue;
    count += 1;
    if (!was || !is) continue;
    for (const key of new Set([...Object.keys(was), ...Object.keys(is)])) {
      if (was[key] !== is[key]) fields.add(key);
    }
  }
  return { count, fields };
}

const THOTS: readonly (keyof Card)[] = ["description", "postgameDescription"];
const CARD_LOOK: readonly (keyof Card)[] = ["color", "highlight", "highlightStyle", "numberEmphasis"];
const LIST_LOOK: readonly (keyof List)[] = ["color", "icon", "numberFormat", "numbersHidden"];

function cardChange(fields: ReadonlySet<string>): string {
  const has = (keys: readonly string[]) => keys.some((key) => fields.has(key));
  if (fields.has("title")) return has(THOTS) ? "move text to thots" : "rename card";
  if (has(THOTS)) return "change thots";
  if (has(CARD_LOOK)) return "change card look";
  if (fields.has("check")) return "change check mark";
  if (fields.has("url")) return "change card link";
  if (fields.has("kind")) return "change card type";
  return "change card";
}

function listChange(fields: ReadonlySet<string>, count: number): string {
  if (fields.has("width")) return count === 1 ? "resize list" : "resize lists";
  if (fields.has("title")) return "rename list";
  if (LIST_LOOK.some((key) => fields.has(key))) return "change list look";
  if (fields.has("url")) return "change list link";
  return "change list";
}
