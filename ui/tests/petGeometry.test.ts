/** Where a move Mochi asked for takes the pet, and the shortcut texts of its menu. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { edgeAt, planMove, settle } from '../src/pet/geometry'
import { formatShortcut } from '../src/shared/shortcut'

const AREA = { width: 1000, height: 800 }
/** Above the Dock: the area without the pet and the margin. */
const LOWEST = 800 - 128 - 140
const FROM = { x: 500, y: 300 }

beforeEach(() => { vi.stubGlobal('screen', { availWidth: AREA.width, availHeight: AREA.height }) })
afterEach(() => { vi.unstubAllGlobals() })

describe('planMove', () => {
  it('keeps a point inside the display and above the Dock', () => {
    expect(planMove({ x: 99999, y: 99999 }, FROM)).toEqual([{ x: 872, y: LOWEST }])
    expect(planMove({ x: -500, y: -500 }, FROM)).toEqual([{ x: 0, y: 0 }])
  })

  it('ignores a nudge of twenty pixels or less', () => {
    expect(planMove({ x: 510, y: 310 }, FROM)).toBeNull()
    expect(planMove({ x: 521, y: 300 }, FROM)).toEqual([{ x: 521, y: 300 }])
  })

  it('hides at a side at the same height, and returns to the middle', () => {
    expect(planMove({ behavior: 'hide_left' }, FROM)).toEqual([{ x: 0, y: 300 }])
    expect(planMove({ behavior: 'hide_right' }, FROM)).toEqual([{ x: 872, y: 300 }])
    expect(planMove({ behavior: 'return' }, FROM)).toEqual([{ x: 500, y: 330 }])
  })

  it('keeps every waypoint inside', () => {
    expect(planMove({ waypoints: [{ x: -10, y: 10 }, { x: 99999, y: 99999 }] }, FROM))
      .toEqual([{ x: 0, y: 10 }, { x: 872, y: LOWEST }])
  })

  it('goes nowhere without a place', () => {
    for (const action of [{}, { waypoints: [] }, { x: 1 }]) expect(planMove(action, FROM)).toBeNull()
  })
})

it('a dropped pet goes to the side only when it is near one', () => {
  const right = window.innerWidth - 128
  expect(settle({ x: 40, y: -5 })).toEqual({ x: 0, y: 0 })
  expect(settle({ x: 41, y: 50 })).toEqual({ x: 41, y: 50 })
  expect(settle({ x: right - 40, y: 50 })).toEqual({ x: right, y: 50 })
  expect([edgeAt(0), edgeAt(200), edgeAt(right)]).toEqual(['left', null, 'right'])
})

it('a shortcut is written with the keys of this keyboard', async () => {
  expect(formatShortcut('CommandOrControl+Option+Super+H')).toBe('Ctrl+Alt+Win+H')
  vi.stubGlobal('navigator', { platform: 'MacIntel' })
  vi.resetModules()
  const mac = await import('../src/shared/shortcut')
  expect(mac.formatShortcut('CommandOrControl+Alt+Control+Shift+H')).toBe('\u2318\u2325\u2303\u21e7H')
})
