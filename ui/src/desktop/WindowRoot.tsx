/**
 * The roots of the Mochi windows the desktop app hosts: styles, the scoped client
 * requests go through, the language, and for a panel its title bar. Without the
 * host's bridge (a browser tab on the same path) they render nothing.
 */
import { Fragment, useEffect, useState, type ReactNode } from 'react'
import { useAppApi, useAppEvents, useLanguageGeneration } from '@kirocrew/app-sdk'
import { X } from 'lucide-react'
import { setTransport } from '../host/appFetch'
import { currentLocale, i18nT, setLanguageOverride } from '../host/i18n'
import { injectCss } from '../host/injectCss'
import { getMochiConfig } from '../mochiApi'
import { desktopBridge, listenForChanges, noteChange, onChange, requestClose } from './bridge'
import type { DesktopWindowBridge } from './types'
import windowCss from './window.css?inline'

/**
 * Follow the language set in Mochi's own settings, or the dashboard's when none
 * is, and return the one in use. `i18nT` reads it when called, so the caller
 * mounts its content again when it changes.
 */
function useWindowLanguage(): string {
  useLanguageGeneration()
  const [, setOverride] = useState('')
  useEffect(() => {
    let alive = true
    const read = async () => {
      const config = await getMochiConfig()
      if (!alive || !config) return
      const next = typeof config.language === 'string' ? config.language : ''
      setLanguageOverride(next)
      setOverride(next)
    }
    void read()
    const off = onChange('settings', () => void read())
    return () => {
      alive = false
      off()
    }
  }, [])
  return currentLocale()
}

/**
 * What every window does on its first draw; the bridge is `null` outside the desktop
 * app. Without *ready* the page says itself when the window can be shown.
 */
function useDesktopWindow(ready = true): { bridge: DesktopWindowBridge | null; language: string } {
  const [bridge] = useState(() => {
    injectCss('window', windowCss)
    return desktopBridge()
  })
  // Set during render so the first request a child makes already goes through it.
  setTransport(useAppApi())
  const language = useWindowLanguage()
  // The gateway's word of a change, also one made in a browser or by Mochi itself.
  useAppEvents('mochi:color-map-changed', () => noteChange('settings'))
  useAppEvents('mochi:gallery-packs-changed', () => noteChange('packs'))

  useEffect(() => {
    if (!bridge) return
    const off = listenForChanges(bridge)
    // The desktop app shows the window once the first frame is painted.
    const frame = ready ? requestAnimationFrame(() => bridge.ready()) : 0
    return () => {
      cancelAnimationFrame(frame)
      off()
    }
  }, [bridge, ready])
  return { bridge, language }
}

/** The root of the transparent window over a whole display. It has no frame of its own. */
export function OverlayRoot({ ready, children }: { ready?: boolean; children: (bridge: DesktopWindowBridge) => ReactNode }) {
  const { bridge } = useDesktopWindow(ready)
  return bridge && <div className="mochi-overlay">{children(bridge)}</div>
}

/**
 * Children given as a function are drawn again on a language change, not mounted
 * again: what the person typed stays.
 */
export function WindowRoot({ title, tools, children }: {
  title: string | (() => ReactNode)
  /** Buttons in the title bar, before the one that closes the window. */
  tools?: () => ReactNode
  children: ReactNode | (() => ReactNode)
}) {
  const { bridge, language } = useDesktopWindow()
  if (!bridge) return null
  return (
    <div className="mochi-window">
      <div className={tools ? 'mochi-window-bar mochi-window-bar-tools' : 'mochi-window-bar'}>
        <span>{typeof title === 'function' ? title() : title}</span>
        {tools?.()}
        <button type="button" aria-label={i18nT('apps.mochi.watchPanel.close')} onClick={requestClose}>
          <X size={14} />
        </button>
      </div>
      <div className="mochi-window-body">
        {typeof children === 'function' ? children() : <Fragment key={language}>{children}</Fragment>}
      </div>
    </div>
  )
}
