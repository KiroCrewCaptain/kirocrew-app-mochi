/**
 * Where the pet may be, in the pixels of the display it is on, and where a move
 * Mochi asked for takes it.
 */
export const PET_SIZE = 128
/** Keeps a walk above the macOS Dock or the taskbar. */
const BOTTOM_MARGIN = 140
/** This near a side, the pet tucks itself behind it. */
const EDGE_ZONE = 40
/** A move shorter than this is not worth a walk. */
const DEAD_BAND = 20

export interface Point { x: number; y: number }
export type Edge = 'left' | 'right'

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value))

export function edgeAt(x: number): Edge | null {
  if (x <= EDGE_ZONE) return 'left'
  return x >= window.innerWidth - PET_SIZE - EDGE_ZONE ? 'right' : null
}

/** While it is dragged, half of the pet may be over a side. */
export function clampDragged({ x, y }: Point): Point {
  return {
    x: clamp(x, -PET_SIZE / 2, window.innerWidth - PET_SIZE / 2),
    y: clamp(y, 0, window.innerHeight - PET_SIZE),
  }
}

/** Where a dropped pet comes to rest: at the side when it was let go near one. */
export function settle(at: Point): Point {
  const { x, y } = clampDragged(at)
  const edge = edgeAt(x)
  return { x: edge === null ? x : edge === 'left' ? 0 : window.innerWidth - PET_SIZE, y }
}

/** What the chat takes at the bottom right: its width in `app.json`, and a gap. */
const CHAT_SPACE = 420 + 40

/** Beside the chat, which opens with the first pet, and clear of the Dock. */
function startPoint(): Point {
  return { x: Math.max(0, window.innerWidth - PET_SIZE - CHAT_SPACE), y: Math.max(0, window.innerHeight - PET_SIZE - 120) }
}

const POSITION_KEY = 'mochi:pet-position'

/** Where the pet was left on this computer, else where it starts. */
export function savedPosition(): Point {
  try {
    const { x, y } = JSON.parse(window.localStorage.getItem(POSITION_KEY) ?? '') as Point
    if (Number.isFinite(x) && Number.isFinite(y)) {
      return { x: clamp(x, 0, window.innerWidth - PET_SIZE), y: clamp(y, 0, window.innerHeight - PET_SIZE) }
    }
  } catch {
    // Never saved, or not readable.
  }
  return startPoint()
}

export function savePosition({ x, y }: Point): void {
  try {
    window.localStorage.setItem(POSITION_KEY, JSON.stringify({ x, y }))
  } catch {
    // The pet starts at its first place next time.
  }
}

/** What `mochi:move` carries, as the pet-action tool wrote it. */
export interface MoveAction {
  x?: number
  y?: number
  waypoints?: Point[]
  behavior?: 'hide_left' | 'hide_right' | 'return'
  interrupt?: boolean
}

/** The points *action* walks through from *from*, or `null` when it goes nowhere. */
export function planMove(action: MoveAction, from: Point): Point[] | null {
  const area = { width: window.screen.availWidth, height: window.screen.availHeight }
  const inArea = ({ x, y }: Point) => ({
    x: clamp(x, 0, area.width - PET_SIZE),
    y: clamp(y, 0, area.height - PET_SIZE - BOTTOM_MARGIN),
  })
  if (action.waypoints?.length) return action.waypoints.map(inArea)
  if (action.behavior === 'hide_left') return [{ x: 0, y: from.y }]
  if (action.behavior === 'hide_right') return [{ x: area.width - PET_SIZE, y: from.y }]
  if (action.behavior === 'return') {
    return [{ x: Math.floor(area.width / 2), y: Math.floor((area.height - BOTTOM_MARGIN) / 2) }]
  }
  if (action.x === undefined || action.y === undefined) return null
  const to = inArea({ x: action.x, y: action.y })
  return Math.abs(to.x - from.x) + Math.abs(to.y - from.y) > DEAD_BAND ? [to] : null
}
