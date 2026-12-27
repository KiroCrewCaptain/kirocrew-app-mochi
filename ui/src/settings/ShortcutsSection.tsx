/**
 * Mochi's shortcuts on this computer. The desktop app takes a chord only right
 * after the person pressed it, so one is bound when it is recorded, not on Save.
 */
import { useEffect, useRef, useState, type FC } from 'react'
import { Keyboard, X } from 'lucide-react'
import type { DesktopShortcut } from '../desktop/types'
import { i18nT } from '../host/i18n'
import { ELECTRON_MAP, MODIFIER_GLYPHS } from '../shared/config'
import { Alert, Section } from './fields'
import { bindShortcut, listShortcuts } from './settingsApi'

const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

const MODIFIER_KEYS: Record<string, string> = {
  Meta: IS_MAC ? '⌘' : 'Win',
  Control: 'Ctrl',
  Alt: 'Alt',
  Shift: 'Shift',
}

/** A pressed key as the desktop app names it, whatever Shift or Option turned it into. */
function keyName(e: KeyboardEvent): string {
  if (MODIFIER_KEYS[e.key]) return MODIFIER_KEYS[e.key]
  if (/^[A-Za-z0-9]$/.test(e.key)) return e.key.toUpperCase()
  if (e.key === ' ') return 'Space'
  const position = /^(?:Key([A-Z])|Digit([0-9])|Arrow(\w+))$/.exec(e.code ?? '')
  return position?.[1] ?? position?.[2] ?? position?.[3] ?? e.key
}

/** `CommandOrControl` is ⌘ on macOS, so Ctrl there needs its own name. */
function accelerator(modifiers: string[], key: string): string {
  const names = MODIFIER_GLYPHS.filter((k) => modifiers.includes(k))
    .map((k) => (IS_MAC && k === 'Ctrl' ? 'Control' : ELECTRON_MAP[k]))
  return [...names, key].join('+')
}

function displayAccelerator(value: string): string[] {
  return value
    .replace(/CommandOrControl/g, IS_MAC ? '⌘' : 'Ctrl')
    .replace(/Command/g, '⌘')
    .replace(/Control/g, 'Ctrl')
    .replace(/Super|Meta/g, IS_MAC ? '⌘' : 'Win')
    .replace(/Option/g, 'Alt')
    .split('+')
}

const ShortcutField: FC<{
  label: string
  desc: string
  value: string
  invalid: boolean
  onRecord: (accelerator: string) => void
}> = ({ label, desc, value, invalid, onRecord }) => {
  const [listening, setListening] = useState(false)
  const [keys, setKeys] = useState<string[]>([])
  const [error, setError] = useState('')
  const pressed = useRef(new Set<string>())

  const reset = (next: boolean, message = '') => {
    pressed.current.clear()
    setKeys([])
    setListening(next)
    setError(message)
  }

  useEffect(() => {
    if (!listening) return
    const onDown = (e: KeyboardEvent) => {
      e.preventDefault()
      e.stopPropagation()
      setError('')
      if (pressed.current.size >= 3) return
      pressed.current.add(keyName(e))
      setKeys([...pressed.current])
    }
    const onUp = () => {
      const modifiers = [...pressed.current].filter((k) => MODIFIER_GLYPHS.includes(k))
      const rest = [...pressed.current].filter((k) => !MODIFIER_GLYPHS.includes(k))
      if (modifiers.length > 0 && rest.length === 1) {
        reset(false)
        onRecord(accelerator(modifiers, rest[0]))
      } else if (pressed.current.size > 0) {
        reset(true, rest.length === 0
          ? i18nT('apps.mochi.settingsPanel.shortcut_need_key')
          : rest.length > 1
            ? i18nT('apps.mochi.settingsPanel.shortcut_one_key')
            : i18nT('apps.mochi.settingsPanel.shortcut_invalid'))
      }
    }
    window.addEventListener('keydown', onDown, true)
    window.addEventListener('keyup', onUp, true)
    return () => {
      window.removeEventListener('keydown', onDown, true)
      window.removeEventListener('keyup', onUp, true)
    }
  }, [listening, onRecord])

  const shown = error || (invalid && !listening ? i18nT('apps.mochi.settingsPanel.shortcut_invalid') : '')
  return (
    <div style={{ marginBottom: 8 }}>
      <div style={{ fontSize: 12, color: 'var(--text)', marginBottom: 1 }}>{label}</div>
      <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 3 }}>{desc}</div>
      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        <div style={{ display: 'flex', gap: 4, flex: 1 }}>
          {(listening && keys.length > 0 ? keys : displayAccelerator(value)).map((k, i) => (
            <span key={i} style={{
              padding: '3px 8px', borderRadius: 4, fontSize: 11, fontWeight: 600,
              background: listening ? 'var(--accent-glow)' : 'var(--bg-input)',
              border: `1px solid ${listening ? 'var(--accent)' : 'var(--border)'}`,
              color: 'var(--text)', minWidth: 28, textAlign: 'center',
            }}>{k}</span>
          ))}
          {listening && keys.length === 0 && (
            <span style={{ fontSize: 11, color: 'var(--text-muted)', fontStyle: 'italic' }}>{i18nT('apps.mochi.settingsPanel.press_keys')}</span>
          )}
        </div>
        <button onClick={() => reset(!listening)}
          aria-label={listening ? i18nT('apps.mochi.editor.cancel') : i18nT('apps.mochi.settingsPanel.record_shortcut')} style={{
            padding: '3px 10px', borderRadius: 6, fontSize: 11, cursor: 'pointer',
            background: listening ? 'var(--danger)' : 'var(--bg-input)',
            border: `1px solid ${listening ? 'var(--danger)' : 'var(--border)'}`,
            color: listening ? '#fff' : 'var(--text)',
            display: 'inline-flex', alignItems: 'center',
          }}>{listening ? <X size={13} /> : <Keyboard size={13} />}</button>
      </div>
      {shown && <div style={{ fontSize: 10, color: 'var(--danger)', marginTop: 2 }}>{shown}</div>}
    </div>
  )
}

export const ShortcutsSection: FC = () => {
  const [shortcuts, setShortcuts] = useState<DesktopShortcut[] | null | undefined>(undefined)
  const [refused, setRefused] = useState<{ id: string; result: 'taken' | 'invalid' } | null>(null)

  useEffect(() => {
    let alive = true
    void listShortcuts().then((list) => { if (alive) setShortcuts(list) })
    return () => { alive = false }
  }, [])

  // The ids Mochi's manifest gives its shortcuts, in the order they are shown.
  const fields = [
    { id: 'screen-capture', label: i18nT('apps.mochi.settingsPanel.screen_capture'), desc: i18nT('apps.mochi.settingsPanel.screen_capture_desc') },
    { id: 'toggle-window', label: i18nT('apps.mochi.settingsPanel.toggle_window'), desc: i18nT('apps.mochi.settingsPanel.toggle_window_desc') },
    { id: 'hide-all', label: i18nT('apps.mochi.settingsPanel.hide_all'), desc: i18nT('apps.mochi.settingsPanel.hide_all_desc') },
  ].flatMap((field) => {
    const shortcut = shortcuts?.find((s) => s.id === field.id)
    return shortcut ? [{ ...field, shortcut }] : []
  })

  const record = async (id: string, chord: string) => {
    const { result, shortcuts: next } = await bindShortcut(id, chord)
    if (next) setShortcuts(next)
    setRefused(result === 'ok' ? null : { id, result })
  }

  // Refused just now, or held by another app since before.
  const taken = fields.filter(({ id, shortcut }) => (
    (refused?.result === 'taken' && refused.id === id) || (shortcut.accelerator !== '' && !shortcut.registered)
  ))

  return (
    <Section title={i18nT('apps.mochi.settingsPanel.shortcuts')}>
      {shortcuts !== undefined && fields.length === 0 && (
        <div style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.6 }}>
          {i18nT('apps.mochi.settingsPanel.shortcuts_desktop_only')}
        </div>
      )}
      {taken.length > 0 && (
        <Alert>{i18nT('apps.mochi.settingsPanel.shortcut_taken', { actions: taken.map((f) => f.label).join(', ') })}</Alert>
      )}
      {fields.map(({ id, label, desc, shortcut }) => (
        <ShortcutField key={id} label={label} desc={desc} value={shortcut.accelerator}
          invalid={refused?.result === 'invalid' && refused.id === id}
          onRecord={(chord) => void record(id, chord)} />
      ))}
    </Section>
  )
}
