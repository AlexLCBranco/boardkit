import { mkdirSync } from 'node:fs'

import { expect, test, type Locator, type Page } from '@playwright/test'

import { LONG_NAME, seedBusyBoard } from './busyBoard'
import { misfits } from './fit'
import { listAt, openBoard, opacityOf } from './helpers'

/**
 * BD-12: every page, panel and menu fits the owner's windows. Each one is
 * opened at each size and `misfits` lists what does not fit (docs/NARROW.md).
 *
 * `NARROW_SHOTS=<folder>` also saves a picture of each, for looking at.
 */

// Real scroll bars: they take room on the owner's screen, and the browser's
// test mode hides them.
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } })

const SIZES = [
  { what: 'the small monitor, whole', width: 1280, height: 890 },
  { what: 'the small monitor, low', width: 1280, height: 650 },
  { what: 'between the two', width: 1366, height: 890 },
  { what: 'between the two', width: 1536, height: 890 },
  { what: 'half of the big screen', width: 960, height: 870 },
  { what: 'half of the big screen, low', width: 960, height: 650 },
  { what: 'half of the small screen', width: 640, height: 870 },
  { what: 'half of the small screen, low', width: 640, height: 650 },
  { what: 'the big window', width: 1900, height: 870 },
]

const canvas = (page: Page) => page.locator('[data-board-canvas]')
const toTheEnd = (page: Page) => canvas(page).evaluate(async (el) => {
  el.scrollTo({ left: el.scrollWidth, behavior: 'instant' })
  // Until the scroll has been told to the page: it closes an open panel.
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
})
const boardMenu = (page: Page) => page.getByRole('button', { name: 'Switch board' }).click()
const fromBoardMenu = async (page: Page, item: string) => {
  await boardMenu(page)
  await page.getByRole('menuitem', { name: item }).click()
}
const shown = (page: Page, role: 'dialog' | 'alertdialog' | 'menu' | 'toolbar') => expect(page.getByRole(role).first()).toBeVisible()

/** Presses one of a card's hover buttons as a hand does, with the mouse at its
    place. Playwright's own `click` may scroll the board first when the card is
    still lifting under the pointer, and a scroll closes the panel it opens. */
async function pressOnCard(page: Page, card: Locator, control: string): Promise<void> {
  await card.hover()
  await expect.poll(() => opacityOf(card.locator('[data-card-actions]'))).toBe(1)
  const box = (await card.locator(`[data-control="${control}"]`).boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
}

/** Every page, panel and menu of the app, and how to get there from the busy board. */
const PAGES: readonly { name: string; open: (page: Page) => Promise<void> }[] = [
  { name: 'board', open: async () => {} },
  {
    name: 'board-right-end',
    open: async (page) => {
      await toTheEnd(page)
      // The last thing on the board can be reached.
      await expect(page.getByRole('button', { name: 'Add a list' })).toBeInViewport({ ratio: 1 })
    },
  },
  {
    name: 'board-list-scrolled-down',
    open: async (page) => {
      await toTheEnd(page)
      const scroller = page.locator('[data-list-scroller]').last()
      await scroller.evaluate((el) => el.scrollTo({ top: el.scrollHeight, behavior: 'instant' }))
      await expect(scroller.getByRole('button', { name: 'Add a card' })).toBeInViewport({ ratio: 1 })
    },
  },
  {
    name: 'board-renaming',
    open: async (page) => {
      await page.locator('[data-board-name]').getByRole('button', { name: 'Board name' }).click()
      await expect(page.locator('[data-board-name] textarea')).toBeFocused()
    },
  },
  { name: 'board-menu', open: async (page) => { await boardMenu(page); await shown(page, 'menu') } },
  { name: 'theme-menu', open: async (page) => { await page.getByRole('button', { name: 'Theme' }).click(); await shown(page, 'menu') } },
  { name: 'trash', open: async (page) => { await page.getByRole('button', { name: 'Recently deleted lists and cards' }).click(); await shown(page, 'dialog') } },
  { name: 'new-board', open: async (page) => { await fromBoardMenu(page, '+ New board'); await shown(page, 'dialog') } },
  { name: 'delete-board', open: async (page) => { await fromBoardMenu(page, 'Delete this board…'); await shown(page, 'alertdialog') } },
  {
    name: 'background',
    open: async (page) => {
      await fromBoardMenu(page, 'Background…')
      await shown(page, 'dialog')
      await page.getByRole('button', { name: 'Custom colour' }).click()
    },
  },
  {
    name: 'search',
    open: async (page) => {
      await page.keyboard.press('Control+k')
      await page.getByRole('dialog').getByRole('combobox').fill('card')
      await expect(page.getByRole('option').first()).toBeVisible()
    },
  },
  { name: 'shortcuts', open: async (page) => { await page.getByRole('button', { name: 'Keyboard shortcuts' }).click(); await shown(page, 'dialog') } },
  { name: 'save-board', open: async (page) => { await page.getByRole('button', { name: 'Save board' }).click(); await shown(page, 'dialog') } },
  {
    name: 'customise-list',
    open: async (page) => {
      await toTheEnd(page)
      const header = page.locator('section header').last()
      await header.hover()
      await header.locator('[data-control="customise"]').click()
      await shown(page, 'dialog')
      await page.getByRole('button', { name: 'Custom colour' }).click()
    },
  },
  {
    name: 'list-menu',
    open: async (page) => {
      await toTheEnd(page)
      const header = page.locator('section header').last()
      await header.hover()
      await header.locator('[data-control="menu"]').click()
      await shown(page, 'menu')
    },
  },
  {
    name: 'customise-card',
    open: async (page) => {
      const card = listAt(page, 0).locator('[data-card-id]').nth(3)
      await pressOnCard(page, card, 'customise')
      await shown(page, 'dialog')
    },
  },
  {
    name: 'card-menu',
    open: async (page) => {
      await toTheEnd(page)
      await page.locator('[data-list-scroller]').last().locator('[data-card-id]').nth(3).click({ button: 'right' })
      await shown(page, 'menu')
    },
  },
  {
    name: 'card-thots-open',
    open: async (page) => {
      const card = listAt(page, 0).locator('[data-card-id]').first()
      await pressOnCard(page, card, 'thots')
      await expect(card.getByText('What I think before the game.')).toBeVisible()
      await page.mouse.move(0, 0)
    },
  },
  {
    name: 'board-link',
    open: async (page) => { await fromBoardMenu(page, "Edit this board's link…"); await shown(page, 'dialog') },
  },
  {
    name: 'style-words',
    open: async (page) => {
      await listAt(page, 0).locator('[data-card-id]').nth(1).getByRole('button', { name: 'Card title' }).click()
      await expect(page.locator('[data-styled-field]')).toBeFocused()
      await page.keyboard.press('Control+a')
      await shown(page, 'toolbar')
      await page.getByRole('button', { name: 'Pick any colour' }).click()
    },
  },
  {
    name: 'cards-picked',
    open: async (page) => {
      // A box drawn from the gap right of the first list, over its cards.
      const first = (await listAt(page, 0).boundingBox())!
      const x = first.x + first.width + 8
      await page.mouse.move(x, first.y + first.height - 40)
      await page.mouse.down()
      await page.mouse.move(x - 60, first.y + 100, { steps: 6 })
      await page.mouse.up()
      await expect(page.getByRole('toolbar', { name: 'Selection' })).toBeVisible()
      await page.getByRole('button', { name: 'Highlight ▾' }).click()
      await shown(page, 'menu')
    },
  },
]

async function check(page: Page, name: string, size: { width: number; height: number }): Promise<string[]> {
  // Menus and dialogs grow into place: wait until nothing is still moving
  // (a "Pulse" highlight never ends, so endless ones don't count).
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity),
  )
  const folder = process.env.NARROW_SHOTS
  if (folder) {
    mkdirSync(folder, { recursive: true })
    await page.screenshot({ path: `${folder}/${size.width}x${size.height}-${name}.jpg`, type: 'jpeg', quality: 75 })
  }
  return (await misfits(page)).map((problem) => `${name}: ${problem}`)
}

for (const size of SIZES) {
  const { width, height, what } = size
  test.describe(`BD-12: ${width} x ${height}, ${what}`, () => {
    test.use({ viewport: { width, height } })

    test('every page, panel and menu of a full board fits', async ({ page }) => {
      test.setTimeout(120_000)
      await seedBusyBoard(page)
      const problems: string[] = []
      for (const { name, open } of PAGES) {
        // By way of an empty page: a plain reload brings the board back where
        // it was scrolled, a moment late, and a scroll closes an open panel.
        await page.goto('about:blank')
        await openBoard(page)
        await open(page)
        problems.push(...(await check(page, name, size)))
      }
      expect(problems).toEqual([])
    })

    test('the first visit, the notices and the "moved" page fit', async ({ page, baseURL }) => {
      const problems: string[] = []
      await openBoard(page)
      await expect(page.getByText('No boards here yet')).toBeVisible()
      problems.push(...(await check(page, 'first-visit', size)))

      await page.goto('./?damage-test')
      await expect(page.getByRole('alert').first()).toBeVisible()
      problems.push(...(await check(page, 'damaged-board', size)))

      // Any other address shows only "This app moved": the same local build,
      // served under a made-up name. Nothing leaves this PC.
      await page.route('http://old-address.test/**', async (route) => {
        const url = new URL(route.request().url())
        await route.fulfill({ response: await route.fetch({ url: new URL(url.pathname, baseURL).href }) })
      })
      await page.goto('http://old-address.test/boardkit/')
      await expect(page.getByText('This app moved to')).toBeVisible()
      problems.push(...(await check(page, 'moved', size)))
      expect(problems).toEqual([])
    })
  })
}

test.describe('BD-12: half of the small screen', () => {
  test.use({ viewport: { width: 640, height: 650 } })

  test('a very long board name is two lines with "…", and a click to rename shows all of it', async ({ page }) => {
    await openBoard(page)
    const name = page.locator('[data-board-name]').getByRole('button', { name: 'Board name' })
    await name.click()
    const field = page.locator('[data-board-name] textarea')
    const long = `${LONG_NAME}. ${LONG_NAME}`
    await field.fill(long)
    await field.press('Enter')
    await expect(name).toHaveText(long)
    const lines = await name.evaluate((el) => (el.clientHeight - 8) / parseFloat(getComputedStyle(el).lineHeight))
    expect(Math.round(lines)).toBe(2)
    expect(await misfits(page)).toEqual([])
    await name.click()
    expect(await field.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThan(2)
  })

  test('the bar over picked cards keeps its words on one line', async ({ page }) => {
    await seedBusyBoard(page)
    await openBoard(page)
    await PAGES.find(({ name }) => name === 'cards-picked')!.open(page)
    const bar = (await page.locator('[role="toolbar"]').boundingBox())!
    expect(bar.height).toBeLessThan(50)
  })

  test('a search result always shows the card, however long the board name is', async ({ page }) => {
    await seedBusyBoard(page)
    await openBoard(page)
    await PAGES.find(({ name }) => name === 'search')!.open(page)
    const row = page.getByRole('option').first()
    const found = (await row.locator('strong').first().boundingBox())!
    const box = (await row.boundingBox())!
    expect(found.x + found.width).toBeLessThan(box.x + box.width)
  })
})
