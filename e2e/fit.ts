import type { Page } from '@playwright/test'

/**
 * What does not fit in the window right now (BD-12), read from the boxes on
 * screen, one line per problem: the page scrolling sideways, text over other
 * text, text cut without "…", a box or a control past the window's side, two
 * controls on each other, a control something else covers, and a header of
 * more than two lines. The rules are CalendarKit's `docs/NARROW.md`.
 *
 * The board itself (`data-board-canvas`) scrolls sideways by design: lists
 * that run past its edge are the board, not a misfit.
 *
 * Whatever floats over the page (a dialog, a menu, a panel) is a layer of its
 * own: it covers what is under it on purpose, so boxes are only compared
 * inside one layer. The version badge is not a layer: it must cover nothing.
 */
export function misfits(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const SLACK = 2
    const TWO_LINES = 93
    const out = new Set<string>()
    const W = document.documentElement.clientWidth
    const H = document.documentElement.clientHeight

    const name = (el: Element) => {
      const said = el.getAttribute('aria-label') ?? el.textContent ?? ''
      return `${el.tagName.toLowerCase()} "${said.trim().slice(0, 40)}"`
    }
    const hidden = (el: Element) =>
      !el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) ||
      el.closest('svg, script, style, .sr-only') !== null
    const scrolls = (overflow: string) => overflow === 'auto' || overflow === 'scroll'

    /** The floating box an element is in, or the page. */
    const layerOf = (el: Element): Element => {
      for (let p: Element | null = el; p; p = p.parentElement) {
        if (getComputedStyle(p).position === 'fixed' && !p.matches('[data-version-badge]')) return p
      }
      return document.body
    }
    /** The part of an element its scrolling and clipping parents let through,
        and whether the board's own sideways scrolling is what limits it. */
    const clipOf = (el: Element) => {
      const c = { l: -1e9, t: -1e9, r: 1e9, b: 1e9, board: false }
      for (let p: Element | null = el; p && p !== document.documentElement; p = p.parentElement) {
        const s = getComputedStyle(p)
        const r = p.getBoundingClientRect()
        if (s.overflowX !== 'visible') {
          if (p.matches('[data-board-canvas]') && (r.left > c.l || r.right < c.r)) c.board = true
          c.l = Math.max(c.l, r.left)
          c.r = Math.min(c.r, r.right)
        }
        if (s.overflowY !== 'visible') {
          c.t = Math.max(c.t, r.top)
          c.b = Math.min(c.b, r.bottom)
        }
        if (s.position === 'fixed') break
      }
      return c
    }

    const wide = document.scrollingElement!.scrollWidth - W
    if (wide > 1) out.add(`the page scrolls sideways by ${wide}px`)

    // ---- Text
    const texts: { el: Element; layer: Element; l: number; t: number; r: number; b: number }[] = []
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    for (let node = walk.nextNode(); node; node = walk.nextNode()) {
      const el = node.parentElement!
      if (!node.textContent!.trim() || hidden(el)) continue
      const c = clipOf(el)
      const layer = layerOf(el)
      const range = document.createRange()
      range.selectNodeContents(node)
      for (const r of range.getClientRects()) {
        if (r.width < 1) continue
        const inBoard = c.board && el.closest('[data-board-canvas]') !== null
        const box = { l: Math.max(r.left, c.l), t: Math.max(r.top, c.t), r: Math.min(r.right, c.r), b: Math.min(r.bottom, c.b) }
        const dots = getComputedStyle(el).textOverflow === 'ellipsis'
        if (!inBoard && !dots && (r.right > c.r + SLACK || r.left < c.l - SLACK)) out.add(`cut: ${name(el)}`)
        if (box.r - box.l < 1 || box.b - box.t < 1) continue
        if (box.r > W + 1 || box.l < -1) out.add(`past the window's side: ${name(el)}`)
        // The letters are lower than their line.
        const lead = (box.b - box.t) * 0.2
        texts.push({ el, layer, ...box, t: box.t + lead, b: box.b - lead })
      }
    }
    texts.sort((a, b) => a.t - b.t)
    texts.forEach((a, i) => {
      for (let j = i + 1; j < texts.length && texts[j].t < a.b; j++) {
        const b = texts[j]
        if (a.layer !== b.layer || a.el === b.el) continue
        if (Math.min(a.r, b.r) - Math.max(a.l, b.l) > SLACK && Math.min(a.b, b.b) - Math.max(a.t, b.t) > SLACK)
          out.add(`text over text: ${name(a.el)} and ${name(b.el)}`)
      }
    })

    // ---- Boxes: sideways scrolling that is not the board's, lists cut at the
    // bottom, floating boxes past the window.
    for (const el of document.body.querySelectorAll('*')) {
      if (hidden(el)) continue
      const s = getComputedStyle(el)
      const isBoard = el.matches('[data-board-canvas]')
      if (!isBoard && scrolls(s.overflowX) && el.clientWidth && el.scrollWidth > el.clientWidth + SLACK)
        out.add(`scrolls sideways: ${name(el)}`)
      if (isBoard && el.scrollHeight > el.clientHeight + SLACK) out.add('the board is cut at the bottom')
      if (s.position === 'fixed' && s.pointerEvents !== 'none') {
        const r = el.getBoundingClientRect()
        if (r.width && (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1))
          out.add(`a floating box runs off the window: ${name(el)}`)
      }
    }

    // ---- Controls
    const badge = document.querySelector('[data-version-badge]')
    const canvas = document.querySelector('[data-board-canvas]')
    if (badge && canvas && badge.getBoundingClientRect().top < canvas.getBoundingClientRect().bottom - 1)
      out.add('the version lies over the board or its scroll bar')
    const controls = [...document.querySelectorAll('button, a[href], input, textarea, [role="menuitem"], [role="slider"]')]
      .concat(badge ? [badge] : [])
      .filter((el) => !hidden(el))
      .map((el) => {
        const r = el.getBoundingClientRect()
        const c = clipOf(el)
        const box = { l: Math.max(r.left, c.l), t: Math.max(r.top, c.t), r: Math.min(r.right, c.r), b: Math.min(r.bottom, c.b) }
        return { el, r, box, layer: layerOf(el), whole: r.width > 0 && box.r - box.l > r.width - 1 && box.b - box.t > r.height - 1 }
      })
      .filter(({ r, box }) => r.width > 0 && box.r - box.l > 1 && box.b - box.t > 1)
    const open = controls.some(({ layer }) => layer.matches('[role="dialog"], [role="alertdialog"]') || layer.querySelector('[role="menu"]'))
    controls.forEach((a, i) => {
      if (!a.el.closest('[data-board-canvas]') && (a.r.right > W + 1 || a.r.left < -1)) out.add(`control past the window's side: ${name(a.el)}`)
      for (const b of controls.slice(i + 1)) {
        if (a.layer !== b.layer || a.el.contains(b.el) || b.el.contains(a.el)) continue
        // A card's buttons lie over its own title while it is hovered (BD-3).
        const card = a.el.closest('[data-card-id]')
        if (card && card === b.el.closest('[data-card-id]') && (a.el.closest('[data-card-actions]') || b.el.closest('[data-card-actions]'))) continue
        if (Math.min(a.box.r, b.box.r) - Math.max(a.box.l, b.box.l) > SLACK && Math.min(a.box.b, b.box.b) - Math.max(a.box.t, b.box.t) > SLACK)
          out.add(`controls on each other: ${name(a.el)} and ${name(b.el)}`)
      }
      // Something else takes the click. Under an open dialog or menu that is
      // the point, so only the floating layers are asked then.
      if (!a.whole || (open && a.layer === document.body) || (a.el as HTMLButtonElement).disabled) return
      if (a.layer === document.body && a.el.closest('[data-board-canvas]')) return
      const at = document.elementFromPoint((a.box.l + a.box.r) / 2, (a.box.t + a.box.b) / 2)
      if (at && !a.el.contains(at) && !at.contains(a.el) && layerOf(at) === a.layer) out.add(`covered: ${name(a.el)} by ${name(at)}`)
    })

    const header = document.querySelector('header')
    const height = header?.getBoundingClientRect().height ?? 0
    if (header && !header.closest('section') && height > TWO_LINES) out.add(`the header is ${height}px high, more than two lines`)
    return [...out]
  })
}
