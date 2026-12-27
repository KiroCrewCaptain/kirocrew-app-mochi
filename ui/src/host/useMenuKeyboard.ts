/**
 * Keyboard handling of an open `role="menu"`, as the dashboard's hook of the same
 * name: the arrows walk the rows and wrap, Home and End jump, Tab stays inside.
 * Closing on Escape is the caller's.
 */
import { useEffect } from 'react'
import { useDocumentImeLatch, type ImeLatch } from './imeLatch'
import { deepActiveElement, isEditableElement } from './editableTarget'

function menuItemsOf(container: HTMLElement | null): HTMLElement[] {
  if (!container) return []
  const sel = '[role="menuitem"],[role="menuitemradio"],[role="menuitemcheckbox"],[role="button"],button'
  return Array.from(container.querySelectorAll<HTMLElement>(sel)).filter(
    el => !el.hasAttribute('disabled') && el.getAttribute('aria-disabled') !== 'true',
  )
}

/** Handle one key press; `true` when the menu used it. */
function handleMenuKeydown(
  e: globalThis.KeyboardEvent,
  getItems: () => HTMLElement[],
  imeLatch: ImeLatch,
): boolean {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') {
    if (e.altKey || e.ctrlKey || e.metaKey) return false
    const focusable = getItems()
    if (focusable.length === 0) return false
    if (!imeLatch.claimKey(e)) return true
    e.preventDefault()
    if (e.key === 'Home') { focusable[0].focus(); return true }
    if (e.key === 'End') { focusable[focusable.length - 1].focus(); return true }
    const idx = focusable.indexOf(document.activeElement as HTMLElement)
    const next = idx === -1
      ? (e.key === 'ArrowDown' ? 0 : focusable.length - 1)
      : (idx + (e.key === 'ArrowDown' ? 1 : -1) + focusable.length) % focusable.length
    focusable[next].focus()
    return true
  }
  if (e.key !== 'Tab') return false
  const focusable = getItems()
  if (focusable.length === 0) return false
  const first = focusable[0]
  const last = focusable[focusable.length - 1]
  if (e.shiftKey && document.activeElement === first) {
    if (!imeLatch.claimKey(e)) return true
    e.preventDefault()
    last.focus()
    return true
  }
  if (!e.shiftKey && document.activeElement === last) {
    if (!imeLatch.claimKey(e)) return true
    e.preventDefault()
    first.focus()
    return true
  }
  return false
}

export function useMenuKeyboard(opts: {
  enabled: boolean
  containerRef: React.RefObject<HTMLElement | null>
  focusFirstOnOpen?: boolean
}): void {
  const { enabled, containerRef, focusFirstOnOpen = true } = opts
  const imeLatch = useDocumentImeLatch(enabled)
  useEffect(() => {
    if (!enabled) return
    const items = () => menuItemsOf(containerRef.current)
    if (focusFirstOnOpen) items()[0]?.focus()
    const onKey = (e: KeyboardEvent) => {
      const active = deepActiveElement()
      // A key typed into a field outside the menu belongs to that field.
      if (active && !containerRef.current?.contains(active)) {
        if (isEditableElement(active)) return
      }
      handleMenuKeydown(e, items, imeLatch)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [enabled, focusFirstOnOpen, containerRef, imeLatch])
}
