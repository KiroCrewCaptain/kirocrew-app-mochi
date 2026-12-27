/**
 * The pet on one display's copy of its window: its art, its bubble and its menu.
 * Every copy keeps up with what the pet does, so it can take it over at once; only
 * the copy that has it draws it, moves it, and tells the backend about it.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useAppEvents } from '@kirocrew/app-sdk'
import type { AnimationSource } from '../animationResolver'
import type { ChatState } from '../chatState'
import type { DesktopWindowBox, DesktopWindowBridge } from '../desktop/types'
import { LottieRenderer } from '../host/LottieRenderer'
import { SpriteRenderer } from '../host/SpriteRenderer'
import { i18nT } from '../host/i18n'
import type { SpriteConfig } from '../shared/appearanceTypes'
import { edgeAt, PET_SIZE, planMove, savedPosition, savePosition, settle, type Edge, type MoveAction, type Point } from './geometry'
import { reportDisplay, reportPeeking } from './petApi'
import { PetBubble, useBubble, useWaitBubble, waitText } from './PetBubble'
import { PetMenu } from './PetMenu'
import { useDrag } from './useDrag'
import { useLook } from './useLook'
import { PANEL, type Arrival } from './useOverlay'
import { usePetState } from './usePetState'
import { useWalking } from './useWalking'

const FADE_MS = 150
/** How often the state and the look are read again, in case an event was missed. */
const REREAD_MS = 60_000
/** How far a pack without a peek of its own goes behind the side. */
const PEEK_SHIFT = 60

function PetArt({ source, sprite, title }: { source: AnimationSource; sprite?: SpriteConfig; title: string }) {
  if (source.format === 'sprite') {
    return (
      <SpriteRenderer src={source.uri} frameWidth={sprite?.frameWidth || PET_SIZE} frameHeight={sprite?.frameHeight || PET_SIZE}
        fps={sprite?.fps || 8} displaySize={PET_SIZE} />
    )
  }
  if (source.format === 'lottie') return <LottieRenderer animationData={source.uri} width={PET_SIZE} height={PET_SIZE} />
  return <img src={source.uri} alt="" title={title} width={PET_SIZE} height={PET_SIZE} draggable={false} />
}

export function PetWidget({ bridge, chat, active, arrival, hidden, onHide, onChat }: {
  bridge: DesktopWindowBridge
  chat: ChatState
  active: boolean
  arrival: Arrival | null
  hidden: boolean
  onHide: () => void
  /** Open the chat, or close it when it is open. */
  onChat: () => void
}) {
  const shown = active && !hidden
  const [pos, setPos] = useState(savedPosition)
  const at = useRef(pos)
  const moveTo = useCallback((p: Point) => {
    at.current = p
    setPos(p)
  }, [])

  const [edge, setEdge] = useState<Edge | null>(null)
  /** What the backend was told; `undefined` in a copy that has not had the pet yet. */
  const tucked = useRef<Edge | null>()
  const tuck = useCallback((next: Edge | null) => {
    if (tucked.current === undefined || (next === null) !== (tucked.current === null)) reportPeeking(next !== null)
    tucked.current = next
    setEdge(next)
  }, [])

  const [opacity, setOpacity] = useState(1)
  const fade = useCallback((apply: () => void) => {
    setOpacity(0)
    setTimeout(() => {
      apply()
      setOpacity(1)
    }, FADE_MS)
  }, [])

  const { name, look, reread: rereadLook } = useLook(fade)
  const { state, mood, reread: rereadState, wake } = usePetState(chat, (apply, from, to) => {
    const art = (s: typeof from) => (edge ? look.art.resolvePeek(s) : look.art.resolve(s, mood)).uri
    if (art(from) === art(to)) apply()
    else fade(apply)
  })

  const { bubble, say, dismiss } = useBubble()
  const { wait, read, noteRead } = useWaitBubble(chat)
  const [bubbleBox, setBubbleBox] = useState<DesktopWindowBox | null>(null)
  const [menu, setMenu] = useState<Point | null>(null)
  const closeMenu = useCallback(() => setMenu(null), [])

  const rest = useCallback(() => {
    savePosition(at.current)
    tuck(edgeAt(at.current.x))
  }, [tuck])
  const { gait, walk, stop } = useWalking({ at, moveTo, onStart: () => tuck(null), onArrive: rest })
  const { onMouseDown, handOver } = useDrag({
    bridge, at, moveTo,
    onGrab: () => {
      stop()
      wake()
    },
    onMove: () => tuck(null),
    onDrop: (p) => {
      moveTo(settle(p))
      rest()
    },
  })

  useEffect(() => {
    if (!active) {
      // The next copy says how the pet is there, so nothing is said here.
      tucked.current = undefined
      setEdge(null)
      return
    }
    handOver(arrival?.dragging === true)
    moveTo(arrival ?? savedPosition())
    tuck(arrival?.dragging ? null : edgeAt(at.current.x))
    reportDisplay()
    window.addEventListener('resize', reportDisplay)
    return () => {
      window.removeEventListener('resize', reportDisplay)
      handOver(false)
      stop()
      closeMenu()
    }
  }, [active, arrival, closeMenu, handOver, moveTo, stop, tuck])

  // An event is not kept for a window that did not hear it.
  useEffect(() => {
    if (!shown) return
    void rereadState()
    const timer = setInterval(() => {
      void rereadState()
      void rereadLook()
    }, REREAD_MS)
    return () => clearInterval(timer)
  }, [shown, rereadState, rereadLook])

  useAppEvents('mochi:move', (data) => {
    if (!shown || !data) return
    const action = data as MoveAction
    const points = planMove(action, at.current)
    if (points) walk(points, action.interrupt === false)
  })

  useAppEvents('mochi:notify', (data) => {
    const said = data as { summary?: unknown; sticky?: unknown; pushToChat?: unknown } | null
    if (typeof said?.summary !== 'string' || !said.summary) return
    say(said.summary, { sticky: said.sticky === true, more: said.pushToChat === true })
  })

  // Put away on one display, a bubble is gone on all.
  useEffect(() => bridge.onMessage?.((_from, message) => {
    const said = message as { petBubbleRead?: unknown; petWaitRead?: unknown; petAsksHidden?: unknown } | null
    if (said?.petBubbleRead === true) dismiss()
    if (said?.petWaitRead === 'approval' || said?.petWaitRead === 'question') noteRead(said.petWaitRead)
    // A copy that opened later has not heard it.
    if (said?.petAsksHidden === true && read) bridge.broadcast?.({ petWaitRead: read })
  }), [bridge, dismiss, noteRead, read])
  const readBubble = () => {
    dismiss()
    bridge.broadcast?.({ petBubbleRead: true })
    if (bubble?.more) bridge.open(PANEL)
  }

  const shift = edge && !look.art.hasPeek() ? (edge === 'left' ? -PEEK_SHIFT : PEEK_SHIFT) : 0
  const petX = pos.x + shift

  useEffect(() => {
    if (!shown) bridge.setHitRegions([])
    // With the menu open the whole display takes the click that closes it.
    else if (menu) bridge.setHitRegions([{ x: 0, y: 0, width: window.innerWidth, height: window.innerHeight }])
    else {
      const pet = { x: petX, y: pos.y, width: PET_SIZE, height: PET_SIZE }
      bridge.setHitRegions(bubbleBox ? [pet, bubbleBox] : [pet])
    }
  }, [bridge, shown, menu, petX, pos.y, bubbleBox])

  if (!shown) return null

  const openChat = () => {
    wake()
    onChat()
  }
  /** Its answer is given in the chat. */
  const answerWait = () => {
    noteRead(wait)
    bridge.broadcast?.({ petWaitRead: wait })
    bridge.open(PANEL)
  }
  const doing = gait ? 'walking' : state
  const source = edge && !gait ? look.art.resolvePeek(doing) : look.art.resolve(doing, gait ? 'neutral' : mood)
  // It faces the middle of the display, unless it walks or looks out from a side.
  const left = gait ? gait.left : edge ? edge === 'right' : pos.x > window.innerWidth / 2
  const transform = [
    // Before the mirror, which would turn its direction.
    shift ? `translateX(${shift}px)` : '',
    left !== look.flipX ? 'scaleX(-1)' : '',
    gait?.tilt ? `rotate(${gait.tilt}deg)` : '',
  ].filter(Boolean).join(' ')

  return (
    <>
      {bubble
        ? <PetBubble key="said" bubble={bubble} pet={{ x: petX, y: pos.y }} label={bubble.more ? undefined : i18nT('apps.mochi.petWidget.dismiss_bubble')} onPress={readBubble} onBox={setBubbleBox} />
        : wait && <PetBubble key={wait} bubble={{ text: waitText(wait, name), fading: false }} pet={{ x: petX, y: pos.y }} onPress={answerWait} onBox={setBubbleBox} />}
      <div
        role="button"
        tabIndex={0}
        aria-label={i18nT('apps.mochi.petWidget.open_chat', { name })}
        onMouseDown={onMouseDown}
        onDoubleClick={openChat}
        onContextMenu={(e) => {
          e.preventDefault()
          setMenu({ x: e.clientX, y: e.clientY })
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            openChat()
          }
        }}
        style={{
          position: 'absolute', left: pos.x, top: pos.y, width: PET_SIZE, height: PET_SIZE, zIndex: 20,
          cursor: 'grab', transition: 'transform 0.3s ease', transform: transform || 'none',
        }}
      >
        <div style={{ width: PET_SIZE, height: PET_SIZE, opacity, transition: 'opacity 200ms ease-in-out', pointerEvents: 'none' }}>
          <PetArt source={source} sprite={look.sprite} title={`${name}: ${doing}`} />
        </div>
      </div>
      {menu && (
        <PetMenu at={menu} bridge={bridge} onHide={onHide} onClose={closeMenu}
          onFailed={() => say(i18nT('apps.mochi.errors.save'))} />
      )}
    </>
  )
}
