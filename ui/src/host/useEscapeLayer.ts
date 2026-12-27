/**
 * One order for everything in a window that answers Escape, as the dashboard's
 * hook of the same name: the layer on top answers, and one press closes one thing.
 */
import { useLayoutEffect, useRef } from 'react'

/** `take` uses the press, `pass` asks the next layer, `yield` leaves it to a listener outside. */
export type EscapeVerdict = 'take' | 'pass' | 'yield'

/** Higher answers first; overlays are asked before every document listener. */
export const ESCAPE_PRIORITY = { panel: -10, composer: 0, flyout: 10, menu: 20, dialog: 20, overlay: 30 } as const

interface Layer { seq: number; priority: number; handle: (e: KeyboardEvent) => EscapeVerdict }

const layers: Layer[] = []
let nextSeq = 0
/** Presses an overlay left alone: the other layers skip them too. */
const yielded = new WeakSet<KeyboardEvent>()

const isOverlay = (layer: Layer) => layer.priority >= ESCAPE_PRIORITY.overlay

function dispatch(e: KeyboardEvent, overlays: boolean): void {
  if (e.key !== 'Escape' || e.defaultPrevented || yielded.has(e)) return
  const ordered = layers.filter(l => isOverlay(l) === overlays).sort((a, b) => b.priority - a.priority || b.seq - a.seq)
  for (const layer of ordered) {
    const verdict = layer.handle(e)
    if (verdict === 'pass') continue
    if (verdict === 'take') { e.preventDefault(); e.stopPropagation() } else yielded.add(e)
    return
  }
}

const onKeyDown = (e: KeyboardEvent) => dispatch(e, false)
const onOverlayKeyDown = (e: KeyboardEvent) => dispatch(e, true)

function push(layer: Layer): () => void {
  const overlay = isOverlay(layer)
  const target: Window | Document = overlay ? window : document
  const listener = overlay ? onOverlayKeyDown : onKeyDown
  const armed = () => layers.some(l => isOverlay(l) === overlay)
  if (!armed()) target.addEventListener('keydown', listener as EventListener, true)
  layers.push(layer)
  return () => {
    const i = layers.indexOf(layer)
    if (i >= 0) layers.splice(i, 1)
    if (!armed()) target.removeEventListener('keydown', listener as EventListener, true)
  }
}

/** Answer Escape while *active*. Returning nothing means `take`. */
export function useEscapeLayer(active: boolean, onEscape: (e: KeyboardEvent) => EscapeVerdict | void, priority = 0): void {
  const handler = useRef(onEscape)
  handler.current = onEscape
  useLayoutEffect(() => {
    if (!active) return
    return push({ seq: ++nextSeq, priority, handle: e => handler.current(e) ?? 'take' })
  }, [active, priority])
}
