import { expect, test } from '@playwright/test'

import { addCard, listAt, opacityOf, openBoard, titleLines } from './helpers'

test.describe('BD-3: a card title uses the whole card width', () => {
  // Short enough for one line across the card, too long for half of it.
  const TITLE = 'Sketch the card grid today'

  test('a title that fits the card is one line', async ({ page }) => {
    await openBoard(page)
    const card = await addCard(listAt(page, 0), TITLE)

    expect(await titleLines(card)).toBe(1)

    // No room is kept for the buttons: the title reaches the card's padding.
    const gap = await card.evaluate((element) => {
      const title = element.querySelector('[data-card-title]')!
      const style = getComputedStyle(element)
      const inner = element.getBoundingClientRect().right - parseFloat(style.paddingRight) - parseFloat(style.borderRightWidth)
      return Math.abs(inner - title.getBoundingClientRect().right)
    })
    expect(gap).toBeLessThan(1)
  })

  test('the buttons show on hover only, and work', async ({ page }) => {
    await openBoard(page)
    const list = listAt(page, 0)
    const card = await addCard(list, TITLE)
    const actions = card.locator('[data-card-actions]')

    await page.mouse.move(0, 0)
    await expect.poll(() => opacityOf(actions)).toBe(0)

    await card.hover()
    await expect.poll(() => opacityOf(actions)).toBe(1)
    // Showing them moves nothing: the title is still one line.
    expect(await titleLines(card)).toBe(1)

    const thots = card.locator('[data-control="thots"]')
    await thots.click()
    await expect(thots).toHaveAttribute('aria-expanded', 'true')

    await card.locator('[data-control="customise"]').click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.keyboard.press('Escape')

    await card.hover()
    await card.locator('[data-control="move"]').click()
    await expect(page.getByRole('menu')).toBeVisible()
    await page.keyboard.press('Escape')

    await card.hover()
    await card.locator('[data-control="delete"]').click()
    await expect(list.locator('[data-card-id]').filter({ hasText: TITLE })).toHaveCount(0)
  })

  test('the buttons are hidden while the title is typed', async ({ page }) => {
    await openBoard(page)
    const card = await addCard(listAt(page, 0), TITLE)

    await card.getByRole('button', { name: 'Card title' }).click()
    await expect(card.locator('textarea')).toBeFocused()
    await card.hover()
    await expect.poll(() => opacityOf(card.locator('[data-card-actions]'))).toBe(0)
  })

  test('a copied image leaves the buttons out', async ({ page }) => {
    await openBoard(page)
    const card = await addCard(listAt(page, 0), TITLE)

    // Copy as image skips everything marked this way (features/board/copyAsImage.ts).
    await expect(card.locator('[data-card-actions]')).toHaveAttribute('data-capture-exclude', 'true')
    await expect(card.locator('[data-card-actions] button')).toHaveCount(4)
    // No button sits outside the group.
    await expect(card.locator('button[data-control]')).toHaveCount(4)
  })
})
