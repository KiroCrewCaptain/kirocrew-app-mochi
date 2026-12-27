/** What the pet says: one bubble, above it or below. */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ChatState } from '../chatState'
import type { DesktopWindowBox } from '../desktop/types'
import { i18nT } from '../host/i18n'
import { PET_SIZE, type Point } from './geometry'

const FADE_MS = 300
const SHOWN_MS = 6000

/** *more*: the chat window has the whole text. */
export interface Bubble { text: string; fading: boolean; more?: boolean }

export function useBubble() {
  const [bubble, setBubble] = useState<Bubble | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const dismiss = useCallback(() => {
    clearTimeout(timer.current)
    setBubble((b) => b && { ...b, fading: true })
    timer.current = setTimeout(() => setBubble(null), FADE_MS)
  }, [])

  /** A *sticky* one stays until it is clicked. */
  const say = useCallback((text: string, { sticky = false, more = false } = {}) => {
    clearTimeout(timer.current)
    setBubble({ text, fading: false, more })
    if (!sticky) timer.current = setTimeout(dismiss, SHOWN_MS)
  }, [dismiss])

  useEffect(() => () => clearTimeout(timer.current), [])
  return { bubble, say, dismiss }
}

/** What the chat may wait for the person to do. */
export type Wait = Extract<ChatState, 'approval' | 'question'>

/**
 * The bubble of a wait: it stays until the wait ends, or until it was read, on this
 * display or another. *read* is the wait another copy already put away.
 */
export function useWaitBubble(chat: ChatState) {
  const wait: Wait | null = chat === 'approval' || chat === 'question' ? chat : null
  const [read, setRead] = useState<Wait | null>(null)
  const before = useRef(wait)
  useEffect(() => {
    const ended = before.current
    before.current = wait
    // The next wait of the same kind is another one.
    if (ended && ended !== wait) setRead((r) => (r === ended ? null : r))
  }, [wait])
  return { wait: wait === read ? null : wait, read, noteRead: setRead }
}

export function waitText(wait: Wait, pet: string): string {
  return wait === 'approval'
    ? i18nT('apps.mochi.approval.bubble_needs_approval_bare', { pet })
    : i18nT('apps.mochi.approval.bubble_needs_answer', { pet })
}

const MAX_WIDTH = 240
/** Kept free at the sides of the display. */
const MARGIN = 12
const TAIL = 8
/** The tail stays off the rounded corners. */
const TAIL_INSET = 20

// The same on every theme: it floats over the person's desktop, not the dashboard.
const COLORS = { background: 'rgba(33,29,37,0.95)', text: '#f2f1f4', shadow: 'rgba(0,0,0,0.45)' }

/** *pet* is where the pet is drawn. *onBox* hears the box the bubble takes. */
export function PetBubble({ bubble, pet, label, onPress, onBox }: {
  bubble: Bubble
  pet: Point
  /** What a press does, when the text does not say it. */
  label?: string
  onPress: () => void
  onBox: (box: DesktopWindowBox | null) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: MAX_WIDTH, height: 60 })
  useLayoutEffect(() => {
    const el = ref.current
    if (el?.offsetHeight) setSize({ width: el.offsetWidth, height: el.offsetHeight })
  }, [bubble.text])

  const { width, height } = size
  const center = pet.x + PET_SIZE / 2
  const above = pet.y > height + MARGIN + 20
  const left = Math.max(MARGIN, Math.min(window.innerWidth - width - MARGIN, center - width / 2))
  const top = above
    ? Math.max(MARGIN, pet.y - height - 14)
    : Math.min(window.innerHeight - height - MARGIN, pet.y + PET_SIZE + 6)
  const tailLeft = Math.max(TAIL_INSET, Math.min(width - TAIL_INSET, center - left)) - 6

  useEffect(() => onBox({ x: left, y: top, width, height }), [left, top, width, height, onBox])
  useEffect(() => () => onBox(null), [onBox])

  const tail = (
    <div style={{ position: 'relative', height: TAIL }}>
      <div style={{
        position: 'absolute', left: tailLeft, width: 0, height: 0,
        borderLeft: '6px solid transparent', borderRight: '6px solid transparent',
        [above ? 'borderTop' : 'borderBottom']: `${TAIL}px solid ${COLORS.background}`,
      }} />
    </div>
  )
  return (
    <div
      ref={ref}
      role="button"
      tabIndex={0}
      aria-label={label}
      onClick={onPress}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPress() } }}
      style={{
        position: 'absolute', left, top, maxWidth: MAX_WIDTH, width: 'max-content', zIndex: 10, cursor: 'pointer',
        animation: bubble.fading ? 'mochiBubbleOut 0.3s ease-in forwards' : 'mochiBubbleIn 0.3s ease-out',
      }}
    >
      {!above && tail}
      <div style={{
        background: COLORS.background, borderRadius: 14, padding: '10px 14px',
        color: COLORS.text, font: '13px/1.5 -apple-system, BlinkMacSystemFont, sans-serif',
        wordBreak: 'break-word', boxShadow: `0 4px 16px ${COLORS.shadow}`,
      }}>{bubble.text}</div>
      {above && tail}
    </div>
  )
}
