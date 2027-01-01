import type { Page } from '@playwright/test'

/**
 * A full board for checking the layout (BD-12): eight lists with long titles,
 * long cards, thots, links, checks, highlights, a folded list and a filled
 * trash, plus a few other boards for the switcher. Written straight into the
 * test browser's own storage, as the app saves it, and thrown away with it.
 */
export const LONG_NAME = 'Basketball season notes and everything I still want to look at before the new year'
export const LONG_WORD = 'Donaudampfschifffahrtsgesellschaftskapitaensmuetzenabzeichen'

const LISTS = [
  'Backlog',
  'Things to watch this week, with a title that takes more than one line',
  LONG_WORD,
  'In progress',
  'Done',
  'Folded away',
  'Ideas for later',
  'Last list',
]
const CARDS = [
  'Short one',
  'A longer card title that needs two or even three lines before it is finished in a normal list',
  LONG_WORD,
  'Lakers at Celtics, second night of a back-to-back',
  'https://example.com/a/very/long/address/that/has/no/spaces/in/it/at/all?and=more',
  'Ring',
  'Over 220 points',
  'Check the injury list',
  'Write it down',
  'Read the notes again',
  'Call back',
  'Last card',
]

interface SavedCard {
  id: string
  title: string
  [field: string]: unknown
}

function busyBoard() {
  const lists: Record<string, object> = {}
  const cards: Record<string, SavedCard> = {}
  const cardOrder: Record<string, string[]> = {}
  const colors = [undefined, 'blue', 'red', undefined, 'green', 'purple', 'teal', 'yellow']
  LISTS.forEach((title, l) => {
    const id = `list-${l}`
    lists[id] = { id, title, color: colors[l], icon: l % 3 === 1 ? 'star' : undefined, hasChecks: l % 2 === 1, numbersHidden: l % 3 === 0, url: l === 1 ? 'https://example.com/' : undefined }
    // The first and the last list are longer than the window is high.
    const count = l === 0 || l === LISTS.length - 1 ? CARDS.length * 2 : 3 + l
    cardOrder[id] = Array.from({ length: count }, (_, c) => {
      const cardId = `card-${l}-${c}`
      cards[cardId] = { id: cardId, title: CARDS[c % CARDS.length] }
      return cardId
    })
  })
  Object.assign(cards['card-0-0'], { description: 'What I think before the game.', postgameDescription: 'What I think after it.' })
  Object.assign(cards['card-0-1'], { url: 'https://example.com/', color: 'yellow' })
  Object.assign(cards['card-0-5'], { highlight: 'blue', highlightStyle: 'outline' })
  Object.assign(cards['card-1-0'], { kind: 'divider' })
  Object.assign(cards['card-1-1'], { kind: 'note', check: 'green', status: 'maybe' })
  const gone = [0, 1, 2].map((n) => {
    const id = `gone-${n}`
    cards[id] = { id, title: CARDS[n] }
    return { cardId: id, listId: 'list-0', deletedAt: 1_700_000_000_000 }
  })
  lists['gone-list'] = { id: 'gone-list', title: LISTS[1] }
  cardOrder['gone-list'] = []
  return {
    version: 2,
    rev: 1,
    board: {
      lists,
      cards,
      cardOrder,
      listOrder: LISTS.map((_, l) => `list-${l}`),
      trash: gone,
      trashedLists: [{ listId: 'gone-list', deletedAt: 1_700_000_000_000 }],
      collapsedLists: { 'list-5': true },
      url: 'https://example.com/',
    },
  }
}

/** Puts the busy board in storage before the app first reads it. */
export async function seedBusyBoard(page: Page): Promise<void> {
  const boards = [
    { id: 'other', name: 'Groceries' },
    { id: 'other-2', name: `${LONG_NAME}, part two` },
    { id: 'busy', name: LONG_NAME },
  ]
  await page.addInitScript(
    ({ boards, busy }) => {
      if (localStorage.getItem('boardkit:registry')) return
      const empty = { version: 2, rev: 1, board: { lists: {}, cards: {}, cardOrder: {}, listOrder: [], trash: [], trashedLists: [] } }
      for (const { id } of boards) localStorage.setItem(`boardkit:board:${id}`, JSON.stringify(id === 'busy' ? busy : empty))
      localStorage.setItem('boardkit:registry', JSON.stringify({ version: 1, boards, activeBoardId: 'busy' }))
    },
    { boards, busy: busyBoard() },
  )
}
