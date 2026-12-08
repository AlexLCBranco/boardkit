import { expect, test, type Locator } from '@playwright/test'

import { addCard, addList, opacityOf, openBoard } from './helpers'

test.describe('BD-6: a list header shows its title and count; the rest on hover', () => {
  const CONTROLS = [
    { control: 'collapse', tip: 'Collapse list' },
    { control: 'thots', tip: 'Show pregame thots on every card' },
    { control: 'copy', tip: 'Copy list as image' },
    { control: 'customise', tip: 'Customise list' },
    { control: 'menu', tip: 'More: copy, move or delete this list' },
  ]

  const box = async (locator: Locator) => (await locator.boundingBox())!

  test('the controls are hidden until the pointer is on the header, and nothing moves', async ({ page }) => {
    await openBoard(page)
    const list = await addList(page, 'Throwaway list')
    const header = list.locator('header')
    const title = header.getByRole('button', { name: 'List title' })
    const count = header.getByText('0', { exact: true })

    await page.mouse.move(0, 0)
    await expect(title).toBeVisible()
    await expect(count).toBeVisible()
    // Only those five, and no delete button one click away.
    await expect(header.locator('button[data-control]')).toHaveCount(CONTROLS.length)
    await expect(header.locator('[data-control="delete"]')).toHaveCount(0)
    for (const { control } of CONTROLS) {
      await expect.poll(() => opacityOf(header.locator(`[data-control="${control}"]`))).toBe(0)
    }
    const before = { title: await box(title), count: await box(count) }

    await title.hover()
    for (const { control } of CONTROLS) {
      await expect.poll(() => opacityOf(header.locator(`[data-control="${control}"]`))).toBe(1)
    }
    expect({ title: await box(title), count: await box(count) }).toEqual(before)

    await page.mouse.move(0, 0)
    await expect.poll(() => opacityOf(header.locator('[data-control="menu"]'))).toBe(0)
  })

  test('every control has a plain-words tooltip that shows at once', async ({ page }) => {
    await openBoard(page)
    const list = await addList(page, 'Throwaway list')
    const header = list.locator('header')

    for (const { control, tip } of CONTROLS) {
      const button = header.locator(`[data-control="${control}"]`)
      const tooltip = () =>
        button.evaluate((element) => {
          const style = getComputedStyle(element, '::after')
          // CSS hands `content` back in quotes.
          return { text: style.content.slice(1, -1), opacity: Number(style.opacity) }
        })
      await header.getByRole('button', { name: 'List title' }).hover()
      // Polled: the pointer may just have left this button (a new list
      // appears under it), and its tooltip takes a moment to fade.
      await expect.poll(tooltip).toEqual({ text: tip, opacity: 0 })
      await button.hover()
      await expect.poll(tooltip, { timeout: 500 }).toEqual({ text: tip, opacity: 1 })
      await expect(button).not.toHaveAttribute('title')
    }
  })

  test('delete is in the "⋯" menu, and undo brings the list back', async ({ page }) => {
    await openBoard(page)
    const list = await addList(page, 'Throwaway list')
    await addCard(list, 'Throwaway card')
    const lists = page.locator('[data-list-scroller]')
    const count = await lists.count()

    await list.locator('header').hover()
    await list.locator('header [data-control="menu"]').click()
    // The controls stay while the menu is open, though the pointer has left.
    await page.getByRole('menuitem', { name: 'Delete list…' }).hover()
    expect(await opacityOf(list.locator('header [data-control="menu"]'))).toBe(1)
    await page.getByRole('menuitem', { name: 'Delete list…' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click()

    await expect(lists).toHaveCount(count - 1)
    await expect(page.getByText('Throwaway card')).toHaveCount(0)

    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(lists).toHaveCount(count)
    await expect(page.locator('[data-card-id]').filter({ hasText: 'Throwaway card' })).toHaveCount(1)
  })
})
