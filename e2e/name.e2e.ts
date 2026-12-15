import { expect, test } from '@playwright/test'

import { openBoard } from './helpers'

/** The app's own name, or a sister app's, with a small "k" in "kit". */
const LOW_K = /\b(Board|Link|Tree|Calendar|Footy|Backlog)kit\b/

test.describe('BD-9: the name is written "BoardKit"', () => {
  test('the tab title reads BoardKit', async ({ page }) => {
    await openBoard(page)
    await expect(page).toHaveTitle('BoardKit')
  })

  test('no text on the page or in the app writes a name with a small k', async ({ page }) => {
    await openBoard(page)
    expect(await page.locator('body').innerText()).not.toMatch(LOW_K)

    // Messages not on screen right now (errors, notices, help) live in the
    // built scripts: none of them may spell a name the old way either.
    const scripts = await page.locator('script[src]').evaluateAll((tags) => tags.map((tag) => (tag as HTMLScriptElement).src))
    expect(scripts.length).toBeGreaterThan(0)
    for (const src of scripts) {
      const code = await (await page.request.get(src)).text()
      expect(code, src).not.toMatch(LOW_K)
    }
  })
})
