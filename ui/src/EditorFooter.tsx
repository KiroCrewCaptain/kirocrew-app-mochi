/**
 * The pack editors' footer: what is missing or went wrong, Cancel and Save.
 */
import { AlertTriangle, Save } from 'lucide-react'
import React from 'react'
import { i18nT } from './host/i18n'
import { fmtList } from './host/format'
import { stateLabel } from './i18nKeys'

interface Props {
  missingStates: string[]
  canSave: boolean
  saving?: boolean
  /** A save that failed. Shown before a missing state, because it is the newer fact. */
  saveError?: string | null
  onCancel: () => void
  onSave: () => void
}

const S = {
  footer: {
    padding: '12px 20px',
    borderTop: '1px solid var(--border)',
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    flexShrink: 0,
  },
  cancelBtn: {
    padding: '8px 20px', borderRadius: 8, border: '1px solid var(--border)',
    background: 'transparent', color: 'var(--text)', fontSize: 12, cursor: 'pointer',
  },
}

export const EditorFooter: React.FC<Props> = ({
  missingStates,
  canSave,
  saving,
  saveError,
  onCancel,
  onSave,
}) => {
  const disabled = !canSave || !!saving
  const notice = saveError || (missingStates.length > 0
    ? i18nT('apps.mochi.editor.missing', { states: fmtList(missingStates.map(s => stateLabel(s))) })
    : '')
  return (
    <div style={S.footer}>
      {notice !== '' && (
        <span
          role={saveError ? 'alert' : undefined}
          style={{ fontSize: 11, color: 'var(--danger)', flex: 1, display: 'inline-flex', alignItems: 'center', gap: 4 }}
        >
          <AlertTriangle size={12} />
          {notice}
        </span>
      )}
      <div style={{ flex: notice !== '' ? undefined : 1 }} />
      <button style={S.cancelBtn} onClick={onCancel}>{i18nT('apps.mochi.editor.cancel')}</button>
      <button
        disabled={disabled}
        onClick={onSave}
        style={{
          padding: '8px 20px', borderRadius: 8, border: 'none', fontSize: 12, fontWeight: 600,
          cursor: disabled ? 'default' : 'pointer',
          background: disabled ? 'var(--bg-input)' : 'var(--accent)',
          color: disabled ? 'var(--text-muted)' : 'var(--accent-text)',
          opacity: disabled ? 0.5 : 1,
        }}
      >
        <Save size={12} style={{ marginRight: 5, verticalAlign: '-2px' }} />
        {saving ? i18nT('apps.mochi.editor.saving') : i18nT('apps.mochi.editor.save')}
      </button>
    </div>
  )
}
