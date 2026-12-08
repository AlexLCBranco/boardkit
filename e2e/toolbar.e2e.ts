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
