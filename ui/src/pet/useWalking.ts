/** Walk the pet through points, one frame at a time. */
import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react'
import type { Point } from './geometry'
import { reportWalkDone, reportWalked } from './petApi'

/** How the pet faces and leans while it walks. */
export interface Gait { left: boolean; tilt: number }

const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y)

function gaitFor(from: Point, to: Point): Gait {
  const angle = Math.atan2(to.y - from.y, to.x - from.x) * (180 / Math.PI)
  const slope = Math.abs(angle)
  const diagonal = (slope > 30 && slope < 60) || (slope > 120 && slope < 150)
  return { left: to.x < from.x, tilt: diagonal ? Math.max(-6, Math.min(6, angle * 0.07)) : 0 }
}

/** *at* is where the pet is now; *onArrive* is told where a walk ended. */
export function useWalking({ at, moveTo, onStart, onArrive }: {
  at: MutableRefObject<Point>
  moveTo: (p: Point) => void
  onStart: () => void
  onArrive: () => void
}) {
  const [gait, setGait] = useState<Gait | null>(null)
  const frame = useRef(0)
  const ahead = useRef<Point[]>([])
  const walked = useRef(0)
  const callbacks = useRef({ moveTo, onStart, onArrive })
  callbacks.current = { moveTo, onStart, onArrive }

  const stop = useCallback(() => {
    cancelAnimationFrame(frame.current)
    frame.current = 0
    ahead.current = []
    reportWalked(walked.current)
    walked.current = 0
    setGait(null)
  }, [])

  const next = useCallback(() => {
    const from = { ...at.current }
    let to = ahead.current.shift()
    while (to && distance(from, to) < 5) to = ahead.current.shift()
    if (!to) {
      const moved = walked.current > 0
      stop()
      if (moved) callbacks.current.onArrive()
      reportWalkDone()
      return
    }
    const target = to
    const length = distance(from, target)
    const duration = Math.max(800, length * 6)
    let began: number | null = null
    let done = 0
    callbacks.current.onStart()
    setGait(gaitFor(from, target))
    const step = (now: number) => {
      began ??= now
      const t = Math.min(1, (now - began) / duration)
      walked.current += (t - done) * length
      done = t
      callbacks.current.moveTo({ x: from.x + (target.x - from.x) * t, y: from.y + (target.y - from.y) * t })
      if (t < 1) frame.current = requestAnimationFrame(step)
      else next()
    }
    frame.current = requestAnimationFrame(step)
  }, [at, stop])

  /** Walk now, or with *after* once the walk in progress ends. */
  const walk = useCallback((points: Point[], after = false) => {
    if (after && frame.current !== 0) {
      ahead.current.push(...points)
      return
    }
    stop()
    ahead.current = [...points]
    next()
  }, [next, stop])

  useEffect(() => stop, [stop])
  return { gait, walk, stop }
}
