/**
 * The root of a Mochi window the desktop app hosts: its styles, its title bar,
 * the scoped client its requests go through, and its language. Without the
 * host's bridge (a browser tab on the same path) it renders nothing.
 */
import { Fragment, useEffect, useState, type ReactNode } from 'react'
import { useAppApi, useLanguageGeneration } from '@kirocrew/app-sdk'
import { X } from 'lucide-react'
import { setTransport } from '../host/appFetch'
import { currentLocale, i18nT, setLanguageOverride } from '../host/i18n'
import { injectCss } from '../host/injectCss'
import { getMochiConfig } from '../mochiApi'
import { desktopBridge, listenForChanges, onChange, requestClose } from './bridge'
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
 * Children given as a function are drawn again on a language change, not mounted
 * again: what the person typed stays.
 */
export function WindowRoot({ title, children }: {
  title: string | (() => string)
  children: ReactNode | (() => ReactNode)
}) {
  const [bridge] = useState(() => {
    injectCss('window', windowCss)
    return desktopBridge()
  })
  // Set during render so the first request a child makes already goes through it.
  setTransport(useAppApi())
  const language = useWindowLanguage()

  useEffect(() => {
    if (!bridge) return
    const off = listenForChanges(bridge)
    // The desktop app shows the window once the first frame is painted.
    const frame = requestAnimationFrame(() => bridge.ready())
    return () => {
      cancelAnimationFrame(frame)
      off()
    }
  }, [bridge])

  if (!bridge) return null
  return (
    <div className="mochi-window">
      <div className="mochi-window-bar">
        <span>{typeof title === 'function' ? title() : title}</span>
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
