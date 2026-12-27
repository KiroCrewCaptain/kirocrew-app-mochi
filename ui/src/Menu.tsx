/** A menu at the pointer, or under a button. */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { ESCAPE_PRIORITY, useEscapeLayer } from './host/useEscapeLayer'
import { useMenuKeyboard } from './host/useMenuKeyboard'

export function MenuRow({ label, Icon, shortcut, danger = false, onPick }: {
  label: string
  Icon: LucideIcon
  shortcut?: string
  danger?: boolean
  onPick: () => void
}) {
  return (
    <div
      role="menuitem"
      tabIndex={0}
      onClick={onPick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          e.stopPropagation()
          onPick()
        }
      }}
      style={{ padding: '6px 16px', fontSize: 12, cursor: 'pointer', color: danger ? 'var(--danger)' : 'var(--text)' }}
      onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.1)' }}
      onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent' }}
    >
      <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ width: 14, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, opacity: 0.85 }}>
          <Icon size={13} />
        </span>
        {label}
        {shortcut && (
          <span style={{ marginLeft: 'auto', paddingLeft: 16, fontSize: 11, color: 'var(--text-muted)', flexShrink: 0 }}>{shortcut}</span>
        )}
      </span>
    </div>
  )
}

export function MenuLine() {
  return <div role="separator" style={{ height: 1, background: 'var(--border)', margin: '2px 0' }} />
}

/** Its rows close it before they act. */
export function Menu({ at, onClose, children }: {
  at: { x: number; y: number }
  onClose: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [place, setPlace] = useState(at)
  // Read while it still has the focus, which the menu takes next.
  const [opener] = useState(() => document.activeElement as HTMLElement | null)
  useMenuKeyboard({ enabled: true, containerRef: ref })
  useEscapeLayer(true, onClose, ESCAPE_PRIORITY.menu)

  useLayoutEffect(() => {
    const menu = ref.current
    return () => { if (menu?.contains(document.activeElement)) opener?.focus?.() }
  }, [opener])

  // After every draw: rows that get their text late change its size.
  useLayoutEffect(() => {
    const box = ref.current?.getBoundingClientRect()
    if (!box) return
    const x = at.x + box.width > window.innerWidth ? Math.max(0, at.x - box.width) : at.x
    const y = at.y + box.height > window.innerHeight ? Math.max(0, at.y - box.height) : at.y
    if (x !== place.x || y !== place.y) setPlace({ x, y })
  })

  useEffect(() => {
    const outside = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) onClose() }
    window.addEventListener('mousedown', outside, true)
    window.addEventListener('blur', onClose)
    return () => {
      window.removeEventListener('mousedown', outside, true)
      window.removeEventListener('blur', onClose)
    }
  }, [onClose])

  return (
    <div ref={ref} role="menu" style={{
      position: 'fixed', left: place.x, top: place.y, zIndex: 99999, minWidth: 160, padding: '4px 0',
      background: 'var(--bg-elevated)', border: '1px solid var(--border)', borderRadius: 6,
      boxShadow: '0 4px 12px var(--shadow)', whiteSpace: 'nowrap',
    }}>{children}</div>
  )
}
