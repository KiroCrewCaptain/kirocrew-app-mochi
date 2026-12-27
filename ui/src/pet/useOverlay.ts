/**
 * The pet's window: one copy covers each display, and the desktop app says which
 * copy has the pet. Hiding it is this page's: the copies stay, and draw nothing.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ChatState } from '../chatState'
import type { DesktopWindowBridge } from '../desktop/types'
import type { Point } from './geometry'
import { reportPresence, reportTurn } from './petApi'

export const PANEL = 'panel'
/** The shortcut that hides Mochi's windows and brings them back. */
export const HIDE_SHORTCUT = 'hide-all'

/** The pet is handed to this copy at a point, in the middle of a drag or after one. */
export interface Arrival extends Point { dragging: boolean }

export function useActive(bridge: DesktopWindowBridge): { active: boolean; arrival: Arrival | null } {
  const [state, setState] = useState<{ active: boolean; arrival: Arrival | null }>({ active: false, arrival: null })
  useEffect(() => bridge.onActive?.(({ active, x, y, dragging }) => {
    setState({ active, arrival: active && x !== undefined && y !== undefined ? { x, y, dragging: dragging === true } : null })
  }), [bridge])
  return state
}

/** The shortcut that opens the chat, or closes it. */
export const CHAT_SHORTCUT = 'toggle-window'

export function useHidden(bridge: DesktopWindowBridge): { hidden: boolean; toggle: () => void; toggleChat: () => void } {
  const [hidden, setHidden] = useState(false)
  const now = useRef(hidden)
  now.current = hidden
  const panelOpen = useRef(false)
  const reopenPanel = useRef(false)

  const toggle = useCallback(() => {
    const next = !now.current
    if (next) {
      reopenPanel.current = panelOpen.current
      bridge.close(PANEL)
    } else if (reopenPanel.current) {
      bridge.open(PANEL)
    }
    setHidden(next)
    bridge.broadcast?.({ petHidden: next, reopenPanel: reopenPanel.current })
  }, [bridge])

  const toggleChat = useCallback(() => {
    if (panelOpen.current) bridge.close(PANEL)
    else bridge.open(PANEL)
  }, [bridge])

  useEffect(() => {
    // A display that was plugged in gets a copy which has not heard that the pet is
    // hidden. The first word about the pet's place says that this one can be answered.
    let asked = false
    const offs = [
      bridge.onActive?.(() => {
        if (!asked) bridge.broadcast?.({ petAsksHidden: true })
        asked = true
      }),
      bridge.onShortcut((id) => {
        if (id === HIDE_SHORTCUT) toggle()
        else if (id === CHAT_SHORTCUT) toggleChat()
      }),
      bridge.onWindowChange?.((id, open) => { if (id === PANEL) panelOpen.current = open }),
      // Another copy did it. This one may have the pet when it is to come back.
      bridge.onMessage?.((_from, message) => {
        const said = message as { petHidden?: unknown; reopenPanel?: unknown; petAsksHidden?: unknown } | null
        if (said?.petAsksHidden === true && now.current) {
          bridge.broadcast?.({ petHidden: true, reopenPanel: reopenPanel.current })
        }
        if (typeof said?.petHidden !== 'boolean') return
        reopenPanel.current = said.reopenPanel === true
        setHidden(said.petHidden)
      }),
    ]
    return () => { for (const off of offs) off?.() }
  }, [bridge, toggle, toggleChat])

  return { hidden, toggle, toggleChat }
}

/**
 * Tell the backend when a turn of the chat starts and ends: during one it holds back
 * what Mochi would say on its own. One copy speaks for all, also while the pet is
 * hidden. A copy that gets the pet in the middle of a turn says it once more, and one
 * that gets it after a turn whose end nobody told says the end.
 */
export function useTurnReport(bridge: DesktopWindowBridge, speaks: boolean, chat: ChatState): void {
  // A wait is a part of the turn.
  const open = chat === 'running' || chat === 'approval' || chat === 'question'
  const waits = open && chat !== 'running'
  const now = useRef(chat)
  now.current = chat
  /** The last word of any copy: a turn is open. */
  const toldOpen = useRef(false)
  useEffect(() => bridge.onMessage?.((_from, message) => {
    const said = (message as { petTurnOpen?: unknown } | null)?.petTurnOpen
    if (typeof said === 'boolean') toldOpen.current = said
  }), [bridge])

  useEffect(() => {
    if (!speaks || (!open && !toldOpen.current)) return
    reportTurn(open ? 'user_input' : now.current === 'error' ? 'error' : 'task_complete')
    toldOpen.current = open
    bridge.broadcast?.({ petTurnOpen: open })
  }, [bridge, speaks, open])

  // What it waits for came from a tool, so it no longer thinks.
  useEffect(() => { if (speaks && waits) reportTurn('tool_call') }, [speaks, waits])
}

const CHAT_SHOWN = 'mochi:chat-shown'

/** The first time the pet is on this computer, its chat opens beside it, once. */
export function useFirstChat(bridge: DesktopWindowBridge, active: boolean): void {
  useEffect(() => {
    if (!active) return
    try {
      if (window.localStorage.getItem(CHAT_SHOWN)) return
      window.localStorage.setItem(CHAT_SHOWN, '1')
    } catch {
      return // Not kept, it would open at every start.
    }
    bridge.open(PANEL)
  }, [bridge, active])
}

const PRESENCE_MS = 30_000

/**
 * Say every 30 seconds that the desktop app runs, and whether the pet can be seen:
 * Mochi does no work on its own without the first, and counts time together only
 * with the second. One copy speaks for all.
 */
export function usePresence(speaks: boolean, shown: boolean): void {
  useEffect(() => {
    if (!speaks) return
    const beat = () => reportPresence(shown && document.visibilityState === 'visible')
    beat()
    const timer = setInterval(beat, PRESENCE_MS)
    document.addEventListener('visibilitychange', beat)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', beat)
    }
  }, [speaks, shown])
}
