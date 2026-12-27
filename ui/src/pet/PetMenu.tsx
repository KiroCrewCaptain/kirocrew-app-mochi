/** The menu a right-click on the pet opens. */
import { useEffect, useState } from 'react'
import { Bell, BellOff, EyeOff, LayoutDashboard, Palette, Settings } from 'lucide-react'
import { getQuietUntil } from '../api'
import type { DesktopWindowBridge } from '../desktop/types'
import { fmtDateFields } from '../host/format'
import { i18nT } from '../host/i18n'
import { Menu, MenuLine, MenuRow } from '../Menu'
import { CHAT } from '../panel/chat'
import { formatShortcut } from '../shared/shortcut'
import type { Point } from './geometry'
import { setQuiet } from './petApi'
import { HIDE_SHORTCUT } from './useOverlay'

export function PetMenu({ at, bridge, onHide, onFailed, onClose }: {
  at: Point
  bridge: DesktopWindowBridge
  onHide: () => void
  onFailed: () => void
  onClose: () => void
}) {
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

  const pick = (action: () => void) => () => {
    onClose()
    action()
  }
  const quiet = (minutes: number) => pick(() => { setQuiet(minutes).catch(onFailed) })
  return (
    <Menu at={at} onClose={onClose}>
      <MenuRow label={i18nT('apps.mochi.menu.gallery')} Icon={Palette} onPick={pick(() => bridge.open('avatar'))} />
      <MenuRow label={i18nT('apps.mochi.menu.settings')} Icon={Settings} onPick={pick(() => bridge.open('settings'))} />
      <MenuRow label={i18nT('apps.mochi.menu.dashboard')} Icon={LayoutDashboard} onPick={pick(() => { void bridge.showSession?.(CHAT) })} />
      <MenuLine />
      {quietUntil > 0
        ? <MenuRow label={i18nT('apps.mochi.menu.quiet_resume', { time: fmtDateFields(quietUntil, { hour: '2-digit', minute: '2-digit' }) })} Icon={Bell} onPick={quiet(0)} />
        : <MenuRow label={i18nT('apps.mochi.menu.quiet_1h')} Icon={BellOff} onPick={quiet(60)} />}
      <MenuRow label={i18nT('apps.mochi.menu.hide')} Icon={EyeOff} shortcut={hideKeys} onPick={pick(onHide)} />
    </Menu>
  )
}
