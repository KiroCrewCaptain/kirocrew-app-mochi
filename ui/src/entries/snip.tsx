/**
 * The snip window: it takes a picture of the screen as it opens, shows itself once it
 * has one, and gives the dragged area to the chat window. Every way out closes it.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { DesktopWindowBridge } from '../desktop/types'
import { OverlayRoot } from '../desktop/WindowRoot'
import { PANEL } from '../pet/useOverlay'
import { reportScreenshot } from '../pet/petApi'
import { captureScreen } from '../snip/capture'
import { offerPicture } from '../snip/handOver'
import { SnipSurface } from '../snip/SnipSurface'

/** It covers the screen, so it never stays longer than this. */
const LIFETIME_MS = 90_000

function Snip({ bridge }: { bridge: DesktopWindowBridge }) {
  const [frame, setFrame] = useState<HTMLCanvasElement | null>(null)
  const endOffer = useRef(() => {})
  const close = useCallback(() => bridge.close(), [bridge])

  useEffect(() => {
    let alive = true
    const timer = setTimeout(close, LIFETIME_MS)
    // The window is hidden until then: the system may ask which screen to share.
    void captureScreen().then((taken) => {
      if (!alive) return
      if (taken) setFrame(taken)
      else close()
    })
    return () => {
      alive = false
      clearTimeout(timer)
      endOffer.current()
    }
  }, [close])

  useEffect(() => {
    if (!frame) {
      bridge.setHitRegions([])
      return
    }
    bridge.setHitRegions([{ x: 0, y: 0, width: window.innerWidth, height: window.innerHeight }])
    bridge.ready()
    // Without the keyboard Escape would not reach it.
    bridge.setFocusable(true)
  }, [bridge, frame])

  const give = useCallback((picture: Blob) => {
    // The screen is free again while the chat opens.
    setFrame(null)
    bridge.setFocusable(false)
    bridge.open(PANEL)
    endOffer.current = offerPicture(picture, () => {
      reportScreenshot()
      close()
    })
  }, [bridge, close])

  return frame && <SnipSurface frame={frame} onPicture={give} onCancel={close} />
}

export default function SnipWindow() {
  return <OverlayRoot ready={false}>{(bridge) => <Snip bridge={bridge} />}</OverlayRoot>
}
