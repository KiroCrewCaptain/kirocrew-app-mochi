/** What the pet is doing and how it feels, as Mochi's backend says. */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useAppEvents } from '@kirocrew/app-sdk'
import type { PetMood } from '../animationResolver'
import { getPetState, type PetState } from '../api'

/** A state is shown at least this long, so that it can be seen. */
const MIN_SHOWN_MS = 2000
const MOOD_MS = 3000
const PASSING_MOODS: ReadonlySet<string> = new Set(['happy', 'scared', 'curious'])

const firstArg = (data: unknown): string => {
  const args = (data as { args?: unknown } | null)?.args
  return Array.isArray(args) && typeof args[0] === 'string' ? args[0] : ''
}

export function usePetState(change: (apply: () => void, from: PetState, to: PetState) => void) {
  const [state, setState] = useState<PetState>('idle')
  const [mood, setMood] = useState<PetMood>('neutral')
  const shown = useRef(state)
  shown.current = state
  const latest = useRef({ state: '', mood: '' })
  const holdUntil = useRef(0)
  const waiting = useRef<ReturnType<typeof setTimeout>>(undefined)
  const moodTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const changeRef = useRef(change)
  changeRef.current = change

  /** A mood that lasts ends when the person or the work moves the pet on. */
  const endLastingMood = useCallback(() => setMood((m) => (PASSING_MOODS.has(m) ? m : 'neutral')), [])

  const noteState = useCallback((next: PetState) => {
    if (!next || latest.current.state === next) return
    latest.current.state = next
    if (next === 'thinking' || next === 'walking') endLastingMood()
    const show = () => {
      changeRef.current(() => setState(next), shown.current, next)
      if (next !== 'idle' && next !== 'walking') holdUntil.current = Date.now() + MIN_SHOWN_MS
    }
    clearTimeout(waiting.current)
    const wait = holdUntil.current - Date.now()
    if (wait <= 0) show()
    else waiting.current = setTimeout(show, wait)
  }, [endLastingMood])

  const noteMood = useCallback((next: string) => {
    latest.current.mood = next
    clearTimeout(moodTimer.current)
    setMood(next as PetMood)
    if (PASSING_MOODS.has(next)) moodTimer.current = setTimeout(() => setMood('neutral'), MOOD_MS)
  }, [])

  useAppEvents('pet:state-change', (data) => noteState(firstArg(data) as PetState))
  useAppEvents('mochi:mood', (data) => noteMood(firstArg(data) || 'neutral'))

  /** Read both again: an event is not kept for a window that did not hear it. */
  const reread = useCallback(async () => {
    const now = await getPetState().catch(() => null)
    if (!now) return
    noteState(now.state)
    if (typeof now.mood === 'string' && now.mood !== latest.current.mood) noteMood(now.mood)
  }, [noteState, noteMood])

  useEffect(() => () => {
    clearTimeout(waiting.current)
    clearTimeout(moodTimer.current)
  }, [])

  /** Picked up while it slept, it wakes. */
  const wake = useCallback(() => {
    endLastingMood()
    setState((s) => (s === 'offline' ? 'idle' : s))
  }, [endLastingMood])

  return { state, mood, reread, wake }
}
