/**
 * Drag the pet with the mouse. The page moves it on its own display; the desktop
 * app follows the pointer over the others and hands the pet to the copy there.
 */
import { useCallback, useEffect, useRef, type MouseEvent as ReactMouseEvent, type MutableRefObject } from 'react'
import type { DesktopWindowBridge } from '../desktop/types'
import { clampDragged, PET_SIZE, type Point } from './geometry'
import { reportDrag } from './petApi'

/** A press whose release was lost ends when the mouse has not moved this long. */
const LOST_RELEASE_MS = 2000

export function useDrag({ bridge, at, moveTo, onGrab, onMove, onDrop }: {
  bridge: DesktopWindowBridge
  at: MutableRefObject<Point>
  moveTo: (p: Point) => void
  onGrab: () => void
  onMove: () => void
  onDrop: (p: Point) => void
}) {
  /** Where the pet is held; `null` in a copy it was handed to, which the desktop app moves. */
  const grip = useRef<Point | null>(null)
  const dragging = useRef(false)
  const followed = useRef(false)
  const lost = useRef<ReturnType<typeof setTimeout>>(undefined)
  const callbacks = useRef({ moveTo, onGrab, onMove, onDrop })
  callbacks.current = { moveTo, onGrab, onMove, onDrop }

  const release = useCallback(() => {
    clearTimeout(lost.current)
    if (!dragging.current) return
    dragging.current = false
    if (!followed.current) return
    followed.current = false
    bridge.endDrag?.()
    // The desktop app may say `end` with the pointer's last place; until then, here.
    callbacks.current.onDrop(at.current)
  }, [at, bridge])

  const watchForLostRelease = useCallback(() => {
    clearTimeout(lost.current)
    lost.current = setTimeout(release, LOST_RELEASE_MS)
  }, [release])

  const onMouseDown = useCallback((e: ReactMouseEvent) => {
    if (e.button !== 0) return
    e.preventDefault()
    callbacks.current.onGrab()
    grip.current = { x: e.clientX - at.current.x, y: e.clientY - at.current.y }
    dragging.current = true
    followed.current = false
    watchForLostRelease()
  }, [at, watchForLostRelease])

  useEffect(() => {
    const move = (e: MouseEvent) => {
      if (!dragging.current || !grip.current) return
      watchForLostRelease()
      if (!followed.current) {
        followed.current = true
        callbacks.current.onMove()
        bridge.beginDrag?.({ offsetX: grip.current.x, offsetY: grip.current.y, width: PET_SIZE, height: PET_SIZE })
      }
      callbacks.current.moveTo(clampDragged({ x: e.clientX - grip.current.x, y: e.clientY - grip.current.y }))
    }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', release)
    return () => {
      window.removeEventListener('mousemove', move)
      window.removeEventListener('mouseup', release)
      clearTimeout(lost.current)
    }
  }, [bridge, release, watchForLostRelease])

  useEffect(() => {
    // The release may come to any copy, whichever the pointer is over.
    const end = () => bridge.endDrag?.()
    const off = bridge.onDrag?.((phase, x, y) => {
      if (phase === 'start') window.addEventListener('mouseup', end, { capture: true, once: true })
      else if (x === undefined || y === undefined) return
      else if (phase === 'move') { if (dragging.current) callbacks.current.moveTo({ x, y }) }
      else {
        window.removeEventListener('mouseup', end, true)
        clearTimeout(lost.current)
        dragging.current = false
        followed.current = false
        reportDrag()
        callbacks.current.onDrop({ x, y })
      }
    })
    return () => {
      window.removeEventListener('mouseup', end, true)
      off?.()
    }
  }, [bridge])

  /** The pet came to this copy, or left it. */
  const handOver = useCallback((held: boolean) => {
    clearTimeout(lost.current)
    grip.current = null
    dragging.current = held
    followed.current = held
  }, [])

  return { onMouseDown, handOver }
}
