import { expect, test } from '@playwright/test'

import { addCard, addList, listAt, opacityOf, openBoard, titleLines } from './helpers'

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
    await expect(card.locator('[data-styled-field]')).toBeFocused()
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

test.describe('BD-4: a card\'s hover buttons say what they are', () => {
  const BUTTONS = [
    { control: 'thots', name: 'Show pregame thots' },
    { control: 'customise', name: 'Customise card' },
    { control: 'move', name: 'Move or copy card to another board' },
    { control: 'delete', name: 'Delete card' },
  ]

  test('each button has a name, a picture and a tooltip that shows at once', async ({ page }) => {
    await openBoard(page)
    const card = await addCard(listAt(page, 0), 'Name the buttons')

    for (const { control, name } of BUTTONS) {
      await card.hover()
      const button = card.locator(`[data-control="${control}"]`)
      await expect(button).toHaveAccessibleName(name)
      await expect(button.locator('svg')).toHaveCount(1)

      const tooltip = () =>
        button.evaluate((element) => {
          const style = getComputedStyle(element, '::after')
          // CSS hands `content` back in quotes.
          return { text: style.content.slice(1, -1), opacity: Number(style.opacity) }
        })
      expect(await tooltip()).toEqual({ text: name, opacity: 0 })
      await button.hover()
      // No waiting: well inside the browser's own one-second tooltip delay.
      await expect.poll(tooltip, { timeout: 500 }).toEqual({ text: name, opacity: 1 })
    }
  })

  test('the buttons are big enough to hit, and delete is last and apart', async ({ page }) => {
    await openBoard(page)
    const card = await addCard(listAt(page, 0), 'Name the buttons')
    await card.hover()

    const boxes = []
    for (const { control } of BUTTONS) {
      const box = (await card.locator(`[data-control="${control}"]`).boundingBox())!
      expect(box.width).toBeGreaterThanOrEqual(24)
      expect(box.height).toBeGreaterThanOrEqual(24)
      boxes.push(box)
    }
    const gapBefore = (index: number) => boxes[index].x - (boxes[index - 1].x + boxes[index - 1].width)
    // Left to right, with delete at the end and further from its neighbour.
    expect(gapBefore(1)).toBeGreaterThanOrEqual(0)
    expect(gapBefore(2)).toBeGreaterThanOrEqual(0)
    expect(gapBefore(3)).toBeGreaterThan(gapBefore(2) + 4)
  })

  test('a tooltip is drawn on top of the card below', async ({ page }) => {
    await openBoard(page)
    const cards = listAt(page, 0).locator('[data-card-id]')
    const zIndex = (index: number) => cards.nth(index).evaluate((element) => getComputedStyle(element).zIndex)

    // A tooltip hangs under its button, over the next card. It is only seen
    // if its own card is lifted above that one while its buttons are in use.
    await cards.nth(0).hover()
    await cards.nth(0).locator('[data-control="delete"]').hover()
    expect(await zIndex(0)).not.toBe('auto')
    expect(await zIndex(1)).toBe('auto')
  })
})

test.describe('BD-5: card numbers are hidden by default', () => {
  test('a new list shows no numbers, and "1 2 3" brings them back', async ({ page }) => {
    await openBoard(page)
    const list = await addList(page, 'Throwaway list')
    const first = await addCard(list, 'First card')
    const second = await addCard(list, 'Second card')

    await expect(list.locator('[data-numbered]')).toHaveCount(0)
    await expect(first).not.toContainText('1')

    // One click in Customise.
    await list.locator('header [data-control="customise"]').click()
    const panel = page.getByRole('dialog')
    await expect(panel.getByRole('button', { name: 'Hidden', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await panel.getByRole('button', { name: '1 2 3', exact: true }).click()

    await expect(list.locator('[data-numbered]')).toHaveCount(2)
    await expect(first).toContainText('1')
    await expect(second).toContainText('2')
  })
})
