/**
 * What the pet is doing and how it feels: what the chat does first, else what
 * Mochi's backend says. A walk is drawn over both by the widget.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useAppEvents } from '@kirocrew/app-sdk'
import type { PetMood } from '../animationResolver'
import { getPetState, type PetState } from '../api'
import type { ChatState } from '../chatState'

/** A state is shown at least this long, so that it can be seen. */
const MIN_SHOWN_MS = 2000
const MOOD_MS = 3000
export const PASSING_MOODS: ReadonlySet<string> = new Set(['happy', 'scared', 'curious'])

/** While the chat waits for an answer the pet rests. */
const CHAT_FACE: Partial<Record<ChatState, PetState>> = { running: 'working', approval: 'working', question: 'idle', error: 'error' }

const firstArg = (data: unknown): string => {
  const args = (data as { args?: unknown } | null)?.args
  return Array.isArray(args) && typeof args[0] === 'string' ? args[0] : ''
}

export function usePetState(chat: ChatState, change: (apply: () => void, from: PetState, to: PetState) => void) {
  const [state, setState] = useState<PetState>('idle')
  const [mood, setMood] = useState<PetMood>('neutral')
  const shown = useRef(state)
  shown.current = state
  const latest = useRef({ state: 'idle' as PetState, mood: '' })
  const chatFace = CHAT_FACE[chat]
  const face = useRef(chatFace)
  /** Awake although the backend still says `offline`, until it says something else. */
  const woken = useRef(false)
  /** What is on screen, or waits to be. */
  const aimed = useRef(state)
  const holdUntil = useRef(0)
  const waiting = useRef<ReturnType<typeof setTimeout>>(undefined)
  const moodTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const changeRef = useRef(change)
  changeRef.current = change

  /** A mood that lasts ends when the person or the work moves the pet on. */
  const endLastingMood = useCallback(() => setMood((m) => (PASSING_MOODS.has(m) ? m : 'neutral')), [])

  const aim = useCallback(() => {
    const { state: said } = latest.current
    const next = face.current ?? (woken.current && said === 'offline' ? 'idle' : said)
    if (aimed.current === next) return
    aimed.current = next
    const show = () => {
      changeRef.current(() => setState(next), shown.current, next)
      if (next !== 'idle' && next !== 'walking') holdUntil.current = Date.now() + MIN_SHOWN_MS
    }
    clearTimeout(waiting.current)
    const wait = holdUntil.current - Date.now()
    if (wait <= 0) show()
    else waiting.current = setTimeout(show, wait)
  }, [])

  const noteState = useCallback((next: PetState) => {
    if (!next || latest.current.state === next) return
    latest.current.state = next
    woken.current = false
    if (next === 'thinking' || next === 'walking') endLastingMood()
    aim()
  }, [aim, endLastingMood])

  useEffect(() => {
    face.current = chatFace
    if (chatFace) {
      // A turn wakes the pet, and it stays awake afterwards.
      endLastingMood()
      woken.current = true
    } else if (latest.current.state !== 'offline') {
      // The backend was told of this turn, and its own word that it ended is on the way.
      latest.current.state = 'idle'
    }
    aim()
  }, [chatFace, aim, endLastingMood])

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
    woken.current = true
    aim()
  }, [aim, endLastingMood])

  return { state, mood, reread, wake }
}
