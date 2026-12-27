/** The menu a right-click on the pet opens. */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Bell, BellOff, EyeOff, LayoutDashboard, type LucideIcon, Palette, Settings } from 'lucide-react'
import { getQuietUntil } from '../api'
import type { DesktopWindowBridge } from '../desktop/types'
import { fmtDateFields } from '../host/format'
import { i18nT } from '../host/i18n'
import { ESCAPE_PRIORITY, useEscapeLayer } from '../host/useEscapeLayer'
import { useMenuKeyboard } from '../host/useMenuKeyboard'
import { formatShortcut } from '../shared/shortcut'
import type { Point } from './geometry'
import { setQuiet } from './petApi'
import { HIDE_SHORTCUT } from './useOverlay'

/** Mochi's own chat, which the dashboard is opened on. */
const CHAT = 'mochi'

function Row({ label, Icon, shortcut, onPick }: {
  label: string
  Icon: LucideIcon
  shortcut?: string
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
      style={{ padding: '6px 16px', fontSize: 12, cursor: 'pointer', color: 'var(--text)' }}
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

export function PetMenu({ at, bridge, onHide, onFailed, onClose }: {
  at: Point
  bridge: DesktopWindowBridge
  onHide: () => void
  onFailed: () => void
  onClose: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [place, setPlace] = useState(at)
  const [quietUntil, setQuietUntil] = useState(0)
  // A hidden pet has no menu, so this row is where its way back is named.
  const [hideKeys, setHideKeys] = useState('')

  useEffect(() => {
    let alive = true
    getQuietUntil().then((until) => { if (alive) setQuietUntil(until) }, () => {})
    void bridge.shortcuts?.().then((list) => {
      const hide = list?.find((s) => s.id === HIDE_SHORTCUT)
      if (alive && hide?.registered) setHideKeys(formatShortcut(hide.accelerator))
    })
    return () => { alive = false }
  }, [bridge])

  useMenuKeyboard({ enabled: true, containerRef: ref })
  useEscapeLayer(true, onClose, ESCAPE_PRIORITY.menu)

  // Its rows arrive in the end with their final width, so this follows them.
  useLayoutEffect(() => {
    const box = ref.current?.getBoundingClientRect()
    if (!box) return
    setPlace({
      x: at.x + box.width > window.innerWidth ? Math.max(0, at.x - box.width) : at.x,
      y: at.y + box.height > window.innerHeight ? Math.max(0, at.y - box.height) : at.y,
    })
  }, [at, quietUntil, hideKeys])

  useEffect(() => {
    const outside = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) onClose() }
    window.addEventListener('mousedown', outside, true)
    window.addEventListener('blur', onClose)
    return () => {
      window.removeEventListener('mousedown', outside, true)
      window.removeEventListener('blur', onClose)
    }
  }, [onClose])

  const pick = (action: () => void) => () => {
    onClose()
    action()
  }
  const quiet = (minutes: number) => pick(() => { setQuiet(minutes).catch(onFailed) })
  return (
    <div ref={ref} role="menu" style={{
      position: 'fixed', left: place.x, top: place.y, zIndex: 99999, minWidth: 160, padding: '4px 0',
      background: 'var(--bg-elevated)', border: '1px solid var(--border)', borderRadius: 6,
      boxShadow: '0 4px 12px var(--shadow)', whiteSpace: 'nowrap',
    }}>
      <Row label={i18nT('apps.mochi.menu.gallery')} Icon={Palette} onPick={pick(() => bridge.open('avatar'))} />
      <Row label={i18nT('apps.mochi.menu.settings')} Icon={Settings} onPick={pick(() => bridge.open('settings'))} />
      <Row label={i18nT('apps.mochi.menu.dashboard')} Icon={LayoutDashboard} onPick={pick(() => { void bridge.showSession?.(CHAT) })} />
      <div role="separator" style={{ height: 1, background: 'var(--border)', margin: '2px 0' }} />
      {quietUntil > 0
        ? <Row label={i18nT('apps.mochi.menu.quiet_resume', { time: fmtDateFields(quietUntil, { hour: '2-digit', minute: '2-digit' }) })} Icon={Bell} onPick={quiet(0)} />
        : <Row label={i18nT('apps.mochi.menu.quiet_1h')} Icon={BellOff} onPick={quiet(60)} />}
      <Row label={i18nT('apps.mochi.menu.hide')} Icon={EyeOff} shortcut={hideKeys} onPick={pick(onHide)} />
    </div>
  )
}
