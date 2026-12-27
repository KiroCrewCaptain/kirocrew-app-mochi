/** A question over the whole window. */
import { useRef } from 'react'
import { useDialogFocusTrap } from '../host/useDialogFocusTrap'
import { ESCAPE_PRIORITY, useEscapeLayer } from '../host/useEscapeLayer'

const button = { borderRadius: 6, padding: '5px 12px', fontSize: 12, cursor: 'pointer' }

export function Question({ title, text, problem, cancelLabel, confirmLabel, busy, onConfirm, onClose }: {
  title: string
  text?: string
  problem?: string
  cancelLabel: string
  /** Left out when there is nothing more to try. */
  confirmLabel?: string
  busy: boolean
  onConfirm: () => void
  onClose: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  useDialogFocusTrap(ref, onClose, { handleEscape: false })
  useEscapeLayer(true, () => { if (!busy) onClose() }, ESCAPE_PRIORITY.dialog)
  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,0.5)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
    }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={title} style={{
        background: 'var(--bg-elevated)', borderRadius: 10, padding: '16px 20px', width: 260,
        border: '1px solid var(--border)', boxShadow: '0 8px 24px var(--shadow)',
      }}>
        <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>{title}</div>
        {text && <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 16, lineHeight: 1.4 }}>{text}</div>}
        {problem && <div role="alert" style={{ fontSize: 12, color: 'var(--danger)', marginBottom: 12, lineHeight: 1.4 }}>{problem}</div>}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button type="button" autoFocus={!confirmLabel} disabled={busy} onClick={onClose} style={{
            ...button, background: 'var(--bg-input)', border: '1px solid var(--border)', color: 'var(--text)',
          }}>{cancelLabel}</button>
          {confirmLabel && (
            <button type="button" disabled={busy} onClick={onConfirm} style={{
              ...button, background: 'var(--danger)', border: 'none', color: 'var(--danger-fg, #fff)', fontWeight: 600,
              opacity: busy ? 0.6 : 1,
            }}>{confirmLabel}</button>
          )}
        </div>
      </div>
    </div>
  )
}
