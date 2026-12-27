/** The captured frame over the whole display: the area dragged over it is the picture, on release. */
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { i18nT } from '../host/i18n'
import { useDialogFocusTrap } from '../host/useDialogFocusTrap'
import { ESCAPE_PRIORITY, useEscapeLayer } from '../host/useEscapeLayer'
import { cutOut, dragBox, type Box } from './capture'

/** A smaller drag is a slip of the hand. */
const MIN_PX = 6
const fit = { maxWidth: '90vw', maxHeight: '80vh' }

export function SnipSurface({ frame, onPicture, onCancel }: {
  frame: HTMLCanvasElement
  onPicture: (picture: Blob) => void
  onCancel: () => void
}) {
  const dialog = useRef<HTMLDivElement>(null)
  const surface = useRef<HTMLDivElement>(null)
  const [from, setFrom] = useState<{ x: number; y: number } | null>(null)
  const [box, setBox] = useState<Box | null>(null)
  // The release is heard outside React, before the last move is drawn.
  const latest = useRef(box)
  const draw = (next: Box | null) => {
    latest.current = next
    setBox(next)
  }
  const src = useMemo(() => frame.toDataURL(), [frame])
  useDialogFocusTrap(dialog, onCancel, { handleEscape: false })
  useEscapeLayer(true, () => onCancel(), ESCAPE_PRIORITY.dialog)

  const point = (e: MouseEvent) => {
    const at = surface.current!.getBoundingClientRect()
    return { x: e.clientX - at.left, y: e.clientY - at.top, width: at.width, height: at.height }
  }

  const release = useCallback(() => {
    setFrom(null)
    const dragged = latest.current
    latest.current = null
    const shown = surface.current?.getBoundingClientRect()
    if (!shown || !dragged || dragged.width < MIN_PX || dragged.height < MIN_PX) {
      setBox(null)
      return
    }
    const scale = frame.width / (shown.width || frame.width)
    const source = {
      x: Math.round(dragged.x * scale), y: Math.round(dragged.y * scale),
      width: Math.round(dragged.width * scale), height: Math.round(dragged.height * scale),
    }
    cutOut(frame, source).then(onPicture, onCancel)
  }, [frame, onPicture, onCancel])

  // A drag may end outside the picture.
  useEffect(() => {
    if (!from) return
    window.addEventListener('mouseup', release)
    return () => window.removeEventListener('mouseup', release)
  }, [from, release])

  return (
    <div ref={dialog} role="dialog" aria-modal="true" aria-label={i18nT('components.snipOverlay.crop_screen_capture')} style={{
      position: 'fixed', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      gap: 16, background: 'rgba(0,0,0,0.5)', cursor: 'crosshair',
    }}>
      <div ref={surface} data-testid="snip-surface" aria-label={i18nT('components.snipOverlay.drag_to_select_the_screen_region_to_capture')}
        onMouseDown={(e) => {
          setFrom(point(e))
          draw(null)
        }}
        onMouseMove={(e) => {
          if (!from) return
          const to = point(e)
          draw(dragBox(from, to, to))
        }}
        style={{ position: 'relative', ...fit }}>
        <img src={src} alt={i18nT('components.snipOverlay.screen_capture_drag_the_area_you_want_it_attache')} draggable={false}
          style={{ display: 'block', pointerEvents: 'none', ...fit }} />
        {box && box.width > 0 && box.height > 0 && (
          <div data-testid="snip-box" style={{
            position: 'absolute', left: box.x, top: box.y, width: box.width, height: box.height, pointerEvents: 'none',
            border: '2px solid var(--accent)', background: 'color-mix(in srgb, var(--accent) 10%, transparent)',
          }} />
        )}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 12, color: '#e0e0e0' }}>
        {i18nT('components.snipOverlay.drag_to_capture_an_area_release_to_attach_esc_to')}
        <button type="button" onClick={onCancel} aria-label={i18nT('components.snipOverlay.cancel_screen_snip')} style={{
          height: 32, padding: '0 12px', borderRadius: 8, fontSize: 13, cursor: 'pointer', color: 'inherit', background: 'none', border: '1px solid rgba(255,255,255,0.3)',
        }}>{i18nT('components.snipOverlay.cancel')}</button>
      </div>
    </div>
  )
}
