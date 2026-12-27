/**
 * This window's bridge to the desktop app, and the changes Mochi's windows tell
 * each other about.
 *
 * A window that saved a change calls `announceChange`: listeners in the same
 * window hear it, and so does every other open Mochi window. The message says
 * only what kind of thing changed, so each listener reads the saved value again.
 */
import type { DesktopWindowBridge } from './types'

/** The host's bridge, or `null` outside a window the desktop app hosts. */
export function desktopBridge(): DesktopWindowBridge | null {
  const raw = (window as unknown as { kirocrewDesktopWindow?: unknown }).kirocrewDesktopWindow
  if (!raw || typeof raw !== 'object') return null
  return typeof (raw as DesktopWindowBridge).level === 'number' ? (raw as DesktopWindowBridge) : null
}

export type Change = 'settings' | 'packs'

const listeners: Record<Change, Set<() => void>> = { settings: new Set(), packs: new Set() }

export function onChange(change: Change, cb: () => void): () => void {
  listeners[change].add(cb)
  return () => { listeners[change].delete(cb) }
}

/** Tell this window's listeners alone. */
export function noteChange(change: Change): void {
  for (const cb of [...listeners[change]]) cb()
}

export function announceChange(change: Change): void {
  noteChange(change)
  desktopBridge()?.broadcast?.({ changed: change })
}

/** Hear the other windows' changes over *bridge*. */
export function listenForChanges(bridge: DesktopWindowBridge): () => void {
  return bridge.onMessage?.((_from, message) => {
    const changed = (message as { changed?: unknown } | null)?.changed
    if (changed === 'settings' || changed === 'packs') noteChange(changed)
  }) ?? (() => {})
}

let closeRequest: (() => void) | null = null

/** Decide what the title bar's close button does, until the returned call. */
export function onCloseRequest(cb: () => void): () => void {
  closeRequest = cb
  return () => { if (closeRequest === cb) closeRequest = null }
}

/** Close this window, or ask the page first when it has something to say. */
export function requestClose(): void {
  if (closeRequest) closeRequest()
  else desktopBridge()?.close()
}
