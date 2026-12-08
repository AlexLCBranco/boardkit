import { Redo2, Undo2 } from "lucide-react";

import { useRedo, useRedoLabel, useUndo, useUndoLabel } from "../../store/selectors";
import styles from "./UndoRedoControls.module.css";

/**
 * The visible half of undo/redo -- the undo and redo shortcuts in
 * `features/shortcuts/registry.ts` do the same two actions, this just makes
 * them discoverable and shows whether there is anything to undo or redo
 * without having to try it.
 *
 * A button that can be used is drawn at full contrast, one that can't is
 * dim (BD-7), and the tooltip names the step it would take back or put
 * back: "Undo: add card" (`domain/historyLabel.ts`).
 */
export function UndoRedoControls() {
  const undo = useUndo();
  const redo = useRedo();
  const undoLabel = useUndoLabel();
  const redoLabel = useRedoLabel();

  return (
    <div className={styles.control}>
      <button
        type="button"
        className={styles.button}
        onClick={undo}
        disabled={undoLabel === null}
        aria-label="Undo"
        data-tip={undoLabel === null ? "Nothing to undo" : `Undo: ${undoLabel} (Ctrl+Z)`}
      >
        <Undo2 aria-hidden="true" />
      </button>
      <button
        type="button"
        className={styles.button}
        onClick={redo}
        disabled={redoLabel === null}
        aria-label="Redo"
        data-tip={redoLabel === null ? "Nothing to redo" : `Redo: ${redoLabel} (Ctrl+Shift+Z)`}
      >
        <Redo2 aria-hidden="true" />
      </button>
    </div>
  );
}
