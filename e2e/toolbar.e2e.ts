import { expect, test, type Locator } from '@playwright/test'

import { addCard, listAt, openBoard } from './helpers'

test.describe('BD-7: undo and redo look usable when they are', () => {
  /** How a button looks: how see-through its arrow is, and its tooltip. */
  const look = (button: Locator) =>
    button.evaluate((element) => ({
      arrow: Number(getComputedStyle(element.querySelector('svg')!).opacity),
      // CSS hands `content` back in quotes.
      tip: getComputedStyle(element, '::after').content.slice(1, -1),
    }))

  test('each arrow is lit after an edit, dim when there is nothing to do, and names the step', async ({ page }) => {
    await openBoard(page)
    const undo = page.getByRole('button', { name: 'Undo' })
    const redo = page.getByRole('button', { name: 'Redo' })
    const cards = listAt(page, 0).locator('[data-card-id]').filter({ hasText: 'Throwaway card' })

    await expect(undo).toBeDisabled()
    await expect(redo).toBeDisabled()
    await expect.poll(() => look(undo)).toEqual({ arrow: 0.3, tip: 'Nothing to undo' })
    await expect.poll(() => look(redo)).toEqual({ arrow: 0.3, tip: 'Nothing to redo' })

    await addCard(listAt(page, 0), 'Throwaway card')
    await expect(undo).toBeEnabled()
    await expect.poll(() => look(undo)).toEqual({ arrow: 1, tip: 'Undo: add card (Ctrl+Z)' })
    await expect.poll(() => look(redo)).toEqual({ arrow: 0.3, tip: 'Nothing to redo' })

    // Lit means as bright as the page's main text, not the grey of a hint.
    const colours = await undo.evaluate((element) => {
      const probe = document.createElement('span')
      probe.style.color = 'var(--text-primary)'
      element.parentElement!.append(probe)
      const wanted = getComputedStyle(probe).color
      probe.remove()
      return { wanted, got: getComputedStyle(element).color }
    })
    expect(colours.got).toBe(colours.wanted)

    // The tooltip shows at once.
    await undo.hover()
    await expect
      .poll(() => undo.evaluate((element) => Number(getComputedStyle(element, '::after').opacity)), { timeout: 500 })
      .toBe(1)

    await undo.click()
    await expect(cards).toHaveCount(0)
    await expect(undo).toBeDisabled()
    await expect(redo).toBeEnabled()
    await expect.poll(() => look(undo)).toEqual({ arrow: 0.3, tip: 'Nothing to undo' })
    await expect.poll(() => look(redo)).toEqual({ arrow: 1, tip: 'Redo: add card (Ctrl+Shift+Z)' })

    await redo.click()
    await expect(cards).toHaveCount(1)
    await expect.poll(() => look(undo)).toEqual({ arrow: 1, tip: 'Undo: add card (Ctrl+Z)' })
  })

  test('the tooltip names other steps too', async ({ page }) => {
    await openBoard(page)
    const undo = page.getByRole('button', { name: 'Undo' })
    const list = listAt(page, 0)
    const card = await addCard(list, 'Throwaway card')

    await card.hover()
    await card.locator('[data-control="delete"]').click()
    await expect(undo).toHaveAttribute('data-tip', 'Undo: delete card (Ctrl+Z)')

    const title = list.locator('header').getByRole('button', { name: 'List title' })
    await title.click()
    await page.keyboard.type(' again')
    await page.keyboard.press('Enter')
    await expect(undo).toHaveAttribute('data-tip', 'Undo: rename list (Ctrl+Z)')
  })
})

test.describe('BD-8: the dot beside the board name says what it means', () => {
  test('it has a plain-words tooltip, and a click makes the backup it asks for', async ({ page }) => {
    await openBoard(page)
    const dot = page.locator('[data-control="backup-dot"]')
    const TIP = 'Your boards have no backup yet. Click to save one.'

    // A fresh browser has never made a backup, so the dot is there.
    await expect(dot).toBeVisible()
    await expect(dot).toHaveAccessibleName(TIP)
    const tooltip = () =>
      dot.evaluate((element) => {
        const style = getComputedStyle(element, '::after')
        // CSS hands `content` back in quotes.
        return { text: style.content.slice(1, -1), opacity: Number(style.opacity) }
      })
    expect(await tooltip()).toEqual({ text: TIP, opacity: 0 })
    await dot.hover()
    await expect.poll(tooltip, { timeout: 500 }).toEqual({ text: TIP, opacity: 1 })

    // The click saves a backup file (thrown away with the test's browser)...
    const [download] = await Promise.all([page.waitForEvent('download'), dot.click()])
    expect(download.suggestedFilename()).toMatch(/^boardkit-backup-\d{4}-\d{2}-\d{2}\.json$/)
    // ...and with a fresh backup there is nothing left to say: the dot goes.
    await expect(dot).toHaveCount(0)
  })
})
