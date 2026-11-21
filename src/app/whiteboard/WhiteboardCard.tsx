import { useMemo } from "react";
import { createStore } from "zustand";

import { EMPTY_HISTORY } from "../../domain/history";
import type { BoardId, Card, ListId } from "../../domain/types";
import { CardItem } from "../../features/board/CardItem";
import { WhiteboardModeContext } from "../../features/board/whiteboardMode";
import { BoardStoreContext } from "../../store/boardContext";
import type { BoardStore } from "../../store/boardStore";
import { readWhiteboardCards } from "./cards";
import styles from "./WhiteboardBoard.module.css";

const LIST = "free" as ListId;

/**
 * One card drawn on its own, outside every list: on the gauntlet whiteboard
 * a card dropped on the empty page lives on the page (gauntlet GT-6 step 2).
 * The same `CardItem` as in a list, from a read-only store that holds only
 * this card, so it looks as it did there, minus what its list gave it (its
 * number, the list's colour). A picture: it takes no presses; the
 * whiteboard picks and moves it. `card` is what `takeWhiteboardCards` gave,
 * kept by the whiteboard (repaired here if it has to be). As wide as the
 * box it is put in.
 */
export function WhiteboardCard({ card }: { readonly card: unknown }) {
  const shown = useMemo(() => readWhiteboardCards([card])[0] as Card | undefined, [card]);
  const store = useMemo(
    () =>
      shown
        ? createStore<BoardStore>(
            () =>
              ({
                lists: { [LIST]: { id: LIST, title: "" } },
                cards: { [shown.id]: shown },
                listOrder: [LIST],
                cardOrder: { [LIST]: [shown.id] },
                trash: [],
                trashedLists: [],
                boardId: "whiteboard:card" as BoardId,
                boards: [],
                history: EMPTY_HISTORY,
                cardDragOrigin: null,
              }) as unknown as BoardStore,
          )
        : null,
    [shown],
  );
  if (!shown || !store) return null;
  return (
    <BoardStoreContext.Provider value={store}>
      <WhiteboardModeContext.Provider value={true}>
        <div className={`${styles.board} ${styles.freeCard}`} data-boardkit-card="" inert>
          <CardItem cardId={shown.id} listId={LIST} thotsMode="hidden" number={null} listCut={false} hasChecks={shown.check !== undefined} singleThots={false} />
        </div>
      </WhiteboardModeContext.Provider>
    </BoardStoreContext.Provider>
  );
}
