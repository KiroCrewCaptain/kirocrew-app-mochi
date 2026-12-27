/**
 * Keyboard handling of a modal dialog, as the dashboard's hook of the same name:
 * focus moves in when it opens and back when it closes, and Tab stays inside.
 */
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { useDocumentImeLatch } from './imeLatch'

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), ' +
  'textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])'

/** What Tab can land on, in DOM order. */
const tabStops = (container: HTMLElement | null): HTMLElement[] =>
  Array.from(container?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])
    .filter((el) => el.tabIndex >= 0 && !el.matches(':disabled'))

// Only the newest mounted trap moves focus on Tab.
let nextTrapOrder = 0
const armedTabTraps = new Set<number>()
const newestArmedTrap = (): number => Math.max(-1, ...armedTabTraps)

export interface DialogFocusTrapOptions {
  enabled?: boolean
  /** `false` when the dialog answers Escape itself. */
  handleEscape?: boolean
  restoreFocus?: boolean
}

export function useDialogFocusTrap(
  containerRef: RefObject<HTMLElement | null>,
  onEscape: () => void,
  { enabled = true, handleEscape = true, restoreFocus = true }: DialogFocusTrapOptions = {},
): void {
  // The element focused before the dialog's own `autoFocus` moved it.
  const [opener] = useState(() => document.activeElement as HTMLElement | null)
  useEffect(() => {
    const active = document.activeElement as HTMLElement | null
    const target = containerRef.current?.contains(active) ? opener : active
    const restoreTo = restoreFocus ? target : null
    const first = tabStops(containerRef.current)[0]
    ;(first ?? containerRef.current)?.focus({ preventScroll: true })
    return () => restoreTo?.focus?.({ preventScroll: true })
  }, [containerRef, restoreFocus, opener])

  const imeLatch = useDocumentImeLatch(enabled)

  const mountOrderRef = useRef(0)
  useLayoutEffect(() => { mountOrderRef.current = ++nextTrapOrder }, [])

  useLayoutEffect(() => {
    if (!enabled) return
    const order = mountOrderRef.current
    armedTabTraps.add(order)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && handleEscape) {
        if (!imeLatch.claimKey(e)) return
        onEscape()
        return
      }
      const container = containerRef.current
      if (e.key !== 'Tab' || !container) return
      if (newestArmedTrap() !== order) return
      const items = tabStops(container).filter((el) => el.offsetParent !== null)
      if (!items.length) return
      const firstEl = items[0]
      const lastEl = items[items.length - 1]
      const active = document.activeElement
      const wrapsForward = !e.shiftKey && active === lastEl
      const wrapsBackward = e.shiftKey && (active === firstEl || active === container)
      const refocuses = !wrapsForward && !wrapsBackward && !container.contains(active)
      if (!wrapsForward && !wrapsBackward && !refocuses) return
      // A Tab an input method is using picks a candidate; it does not leave the field.
      if (!imeLatch.claimKey(e)) return
      e.preventDefault()
      ;(wrapsBackward ? lastEl : firstEl).focus()
    }
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      armedTabTraps.delete(order)
    }
  }, [containerRef, onEscape, enabled, handleEscape, imeLatch])
}
