import { expect, type Locator, type Page } from '@playwright/test'

/**
 * Shared steps for the end-to-end tests.
 *
 * Every test starts in a fresh browser profile, so the app opens on its
 * starter board and everything a test makes is thrown away with the profile.
 */

/** Opens the app and waits for the starter board's cards. */
export async function openBoard(page: Page): Promise<void> {
  await page.goto('./')
  await expect(page.locator('[data-card-id]').first()).toBeVisible()
}

/** A list column, by its position on the board (0 = leftmost). */
export function listAt(page: Page, index: number): Locator {
  return page.locator('section:has([data-list-scroller])').nth(index)
}

/** Adds a card at the bottom of a list and returns it. */
export async function addCard(list: Locator, title: string): Promise<Locator> {
  await list.getByRole('button', { name: 'Add a card' }).click()
  const field = list.getByPlaceholder('Enter a title for this card…')
  await field.fill(title)
  await field.press('Enter')
  await field.press('Escape')
  const card = list.locator('[data-card-id]').filter({ hasText: title })
  await expect(card).toHaveCount(1)
  return card
}

/** Adds a list at the right end of the board and returns it. */
export async function addList(page: Page, title: string): Promise<Locator> {
  const before = await page.locator('[data-list-scroller]').count()
  await page.getByRole('button', { name: 'Add a list' }).click()
  const field = page.getByPlaceholder('Enter list title…')
  await field.fill(title)
  await field.press('Enter')
  await expect(page.locator('[data-list-scroller]')).toHaveCount(before + 1)
  // Enter on a new list opens its card field; close it so nothing is half typed.
  await page.keyboard.press('Escape')
  return listAt(page, before)
}

/** How see-through an element is right now: 1 = fully shown, 0 = hidden. */
export function opacityOf(locator: Locator): Promise<number> {
  return locator.evaluate((element) => Number(getComputedStyle(element).opacity))
}

/** How many lines of text a card's title takes. */
export function titleLines(card: Locator): Promise<number> {
  return card.locator('[data-card-title]').evaluate((title) => {
    const lineHeight = parseFloat(getComputedStyle(title).lineHeight)
    return Math.round(title.getBoundingClientRect().height / lineHeight)
  })
}
