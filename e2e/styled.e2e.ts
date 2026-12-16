import { expect, test, type Locator, type Page } from '@playwright/test'

import { addCard, addList, listAt, openBoard } from './helpers'

/**
 * BD-10: colour or style only the words you selected in a card or a list
 * title. Every test starts in a fresh browser profile, so what it makes is
 * thrown away with it.
 */

/** Opens a title for editing and selects its first `count` letters. */
async function selectStart(page: Page, title: Locator, count: number): Promise<void> {
  await title.click()
  const field = page.locator('[data-styled-field]')
  await expect(field).toBeFocused()
  await page.keyboard.press('Control+Home')
  for (let i = 0; i < count; i++) await page.keyboard.press('Shift+ArrowRight')
  await expect(page.getByRole('toolbar', { name: 'Style the selected words' })).toBeVisible()
}

const bar = (page: Page) => page.getByRole('toolbar', { name: 'Style the selected words' })

test.describe('BD-10: style only the selected words of a title', () => {
  test('colour two words of a card; a reload keeps them, the rest stays plain', async ({ page }) => {
    await openBoard(page)
    const card = await addCard(listAt(page, 0), 'Lakers cover tonight')

    await selectStart(page, card.getByRole('button', { name: 'Card title' }), 'Lakers cover'.length)
    await bar(page).getByRole('button', { name: 'Make red' }).click()
    // The words are red while still typing.
    await expect(page.locator('[data-styled-field] [data-c="red"]')).toHaveText('Lakers cover')
    await page.keyboard.press('Enter')

    const title = card.locator('[data-card-title]')
    await expect(title.locator('[data-c="red"]')).toHaveText('Lakers cover')
    await expect(title.getByRole('button', { name: 'Card title' })).toHaveText('Lakers cover tonight')

    await page.reload()
    const again = listAt(page, 0).locator('[data-card-id]').filter({ hasText: 'Lakers cover tonight' })
    await expect(again.locator('[data-card-title] [data-c="red"]')).toHaveText('Lakers cover')
    // Only those words: one styled piece, and it is red and nothing else.
    await expect(again.locator('[data-card-title] [data-c]')).toHaveCount(1)
    const red = await again.locator('[data-c="red"]').evaluate((el) => getComputedStyle(el).color)
    const plain = await again.locator('[data-card-title] [data-inline-display]').evaluate((el) => getComputedStyle(el).color)
    expect(red).not.toBe(plain)

    // Search still finds the plain words.
    await expect(again.getByRole('button', { name: 'Card title' })).toHaveText('Lakers cover tonight')
  })

  test('bold, italic and highlight in a list title, and pressing again takes it off', async ({ page }) => {
    await openBoard(page)
    const list = await addList(page, 'Sunday picks')
    const title = list.locator('h2').getByRole('button', { name: 'List title' })

    await selectStart(page, title, 'Sunday'.length)
    await bar(page).getByRole('button', { name: 'Bold' }).click()
    await bar(page).getByRole('button', { name: 'Italic (slanted)' }).click()
    await bar(page).getByRole('button', { name: 'Highlight' }).click()
    await expect(bar(page).getByRole('button', { name: 'Bold' })).toHaveAttribute('aria-pressed', 'true')
    await bar(page).getByRole('button', { name: 'Highlight' }).click()
    await page.keyboard.press('Enter')

    const styled = list.locator('h2 [data-b]')
    await expect(styled).toHaveText('Sunday')
    await expect(styled).toHaveAttribute('data-i', '')
    await expect(list.locator('h2 [data-h]')).toHaveCount(0)

    await page.reload()
    const again = page.locator('section:has([data-list-scroller])').filter({ hasText: 'Sunday picks' })
    await expect(again.locator('h2 [data-b][data-i]')).toHaveText('Sunday')
    await expect(again.locator('h2').getByRole('button', { name: 'List title' })).toHaveText('Sunday picks')
  })

  test('undo takes one style change back', async ({ page }) => {
    await openBoard(page)
    const card = await addCard(listAt(page, 0), 'Over 220 points')

    await selectStart(page, card.getByRole('button', { name: 'Card title' }), 'Over'.length)
    await bar(page).getByRole('button', { name: 'Make green' }).click()
    await page.keyboard.press('Enter')
    await expect(card.locator('[data-c="green"]')).toHaveText('Over')

    await page.keyboard.press('Escape')
    await page.locator('body').click({ position: { x: 5, y: 5 } })
    await page.keyboard.press('Control+z')
    await expect(card.locator('[data-c]')).toHaveCount(0)
    await expect(card.getByRole('button', { name: 'Card title' })).toHaveText('Over 220 points')
  })

  test('Ctrl+B in the field makes the selected words bold', async ({ page }) => {
    await openBoard(page)
    const card = await addCard(listAt(page, 0), 'Keep it simple')
    await selectStart(page, card.getByRole('button', { name: 'Card title' }), 'Keep'.length)
    await page.keyboard.press('Control+b')
    await page.keyboard.press('Enter')
    await expect(card.locator('[data-b]')).toHaveText('Keep')
  })

  test('copy and paste of a card keeps its styled words', async ({ page }) => {
    await openBoard(page)
    const list = listAt(page, 0)
    const card = await addCard(list, 'Copy me please')
    await selectStart(page, card.getByRole('button', { name: 'Card title' }), 'Copy'.length)
    await bar(page).getByRole('button', { name: 'Make blue' }).click()
    await page.keyboard.press('Enter')
    await page.keyboard.press('Escape')

    // Pick the card with a marquee from the empty board just right of its
    // list, then copy it.
    const box = (await card.boundingBox())!
    const column = (await list.boundingBox())!
    await page.mouse.move(column.x + column.width + 4, box.y + box.height / 2)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 5 })
    await page.mouse.up()
    await page.keyboard.press('Control+c')

    const target = await addList(page, 'Paste here')
    await target.hover()
    await page.keyboard.press('Control+v')
    const pasted = target.locator('[data-card-id]').filter({ hasText: 'Copy me please' })
    await expect(pasted).toHaveCount(1)
    await expect(pasted.locator('[data-c="blue"]')).toHaveText('Copy')
  })

  test('a board saved before styled words opens unchanged', async ({ page }) => {
    await openBoard(page)
    const titles = page.locator('[data-card-title] [data-inline-display]')
    const before = await titles.allTextContents()
    await page.reload()
    await expect(page.locator('[data-card-id]').first()).toBeVisible()
    expect(await titles.allTextContents()).toEqual(before)
    await expect(page.locator('[data-card-title] [data-c], [data-card-title] [data-b], h2 [data-b]')).toHaveCount(0)
    // A plain title is still the plain button it always was.
    await expect(page.getByRole('button', { name: 'Card title' }).first()).toBeVisible()
  })
})

test.describe('BD-11: selected words can take any colour', () => {
  test('pick a colour of your own for a few words; a reload keeps it', async ({ page }) => {
    await openBoard(page)
    const card = await addCard(listAt(page, 0), 'Dodgers win big')

    await selectStart(page, card.getByRole('button', { name: 'Card title' }), 'Dodgers'.length)
    await bar(page).getByRole('button', { name: 'Pick any colour' }).click()
    // Typing in the picker takes the focus from the title; the edit stays open.
    const hex = bar(page).getByRole('textbox', { name: 'Hex colour' })
    await hex.fill('#ff6600')
    await expect(page.locator('[data-styled-field] [data-c="#ff6600"]')).toHaveText('Dodgers')
    await hex.press('Enter')
    // The picker closes and the same words are selected again in the title.
    await expect(page.locator('[data-styled-field]')).toBeFocused()
    await expect(bar(page).getByRole('button', { name: 'Take off #ff6600' })).toHaveAttribute('aria-pressed', 'true')
    await page.keyboard.press('Enter')

    await page.reload()
    const again = listAt(page, 0).locator('[data-card-id]').filter({ hasText: 'Dodgers win big' })
    const words = again.locator('[data-card-title] [data-c="#ff6600"]')
    await expect(words).toHaveText('Dodgers')
    expect(await words.evaluate((el) => getComputedStyle(el).color)).toBe('rgb(255, 102, 0)')
    await expect(again.getByRole('button', { name: 'Card title' })).toHaveText('Dodgers win big')

    // The colour is now one of the recent ones, one press away on other words.
    await selectStart(page, again.getByRole('button', { name: 'Card title' }), 'Dodgers win'.length)
    await expect(bar(page).getByRole('button', { name: 'Make #ff6600' })).toBeVisible()
  })

  test('a press in the colour area keeps the edit open; Escape closes the picker', async ({ page }) => {
    await openBoard(page)
    const card = await addCard(listAt(page, 0), 'Rams by seven')

    await selectStart(page, card.getByRole('button', { name: 'Card title' }), 'Rams'.length)
    await bar(page).getByRole('button', { name: 'Pick any colour' }).click()
    await bar(page).getByRole('slider', { name: 'Color' }).click({ position: { x: 20, y: 20 } })
    await expect(page.locator('[data-styled-field]')).toBeVisible()
    await expect(page.locator('[data-styled-field] [data-c^="#"]')).toHaveText('Rams')
    await page.keyboard.press('Escape')
    await expect(bar(page).getByRole('slider', { name: 'Color' })).toHaveCount(0)
    await expect(page.locator('[data-styled-field]')).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(card.locator('[data-card-title] [data-c^="#"]')).toHaveText('Rams')
  })
})
