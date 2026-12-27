/** Which Crew's Mochi the pet on this computer shows. */
import { useEffect, useState } from 'react'
import type { DesktopGateways } from '../desktop/types'
import { i18nT } from '../host/i18n'
import { listCrews } from './settingsApi'

export const THIS_COMPUTER = 'self'

/** A Crew that connects, or one where Mochi is turned on, shows without reopening the window. */
const REFRESH_MS = 5000

type Crew = DesktopGateways['gateways'][number]

/** Only a connected Crew can be picked; the chosen one stays listed when it went away. */
export function visibleCrews(crews: Crew[], current: string): Crew[] {
  return crews.filter((crew) => crew.connected || crew.id === current)
}

function stateText(crew: Crew): string {
  if (crew.appEnabled === false) return i18nT('apps.mochi.instances.mochi_off')
  if (crew.connected) return ''
  if (crew.state === 'connecting') return i18nT('apps.mochi.instances.connecting')
  if (crew.state === 'error') return i18nT('apps.mochi.instances.errored')
  return i18nT('apps.mochi.instances.not_connected')
}

function Row({ label, sub, selected, disabled, onPick }: {
  label: string
  sub: string
  selected: boolean
  disabled: boolean
  onPick: () => void
}) {
  return (
    <div
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-pressed={selected}
      aria-disabled={disabled || undefined}
      onClick={disabled ? undefined : onPick}
      onKeyDown={(e) => {
        if (!disabled && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault()
          onPick()
        }
      }}
      style={{
        display: 'flex', alignItems: 'center', gap: 8, padding: '7px 8px', marginBottom: 4, borderRadius: 6,
        background: selected ? 'var(--accent-glow)' : 'var(--bg-input)',
        border: `1px solid ${selected ? 'var(--accent)' : 'transparent'}`,
        opacity: disabled && !selected ? 0.55 : 1,
        cursor: disabled ? 'default' : 'pointer',
      }}
    >
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 12, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {label}
        </div>
        {sub && <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>{sub}</div>}
      </div>
      {selected && (
        <span style={{ fontSize: 10, color: 'var(--accent)' }}>{i18nT('apps.mochi.instances.current')}</span>
      )}
    </div>
  )
}

/** *value* is empty until the current choice is known. */
export function CrewsList({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const [view, setView] = useState<Pick<DesktopGateways, 'state' | 'gateways'> | null>(null)

  useEffect(() => {
    let alive = true
    const load = async () => {
      const next = await listCrews()
      if (alive) setView(next ?? { state: 'error', gateways: [] })
    }
    void load()
    const timer = setInterval(() => void load(), REFRESH_MS)
    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [])

  const note = { fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.6 }
  const small = { ...note, fontSize: 10 }
  return (
    <>
      <div style={{ ...note, marginBottom: 8 }}>{i18nT('apps.mochi.instances.blurb')}</div>
      <Row label={i18nT('apps.mochi.instances.this_computer')} sub="" selected={value === THIS_COMPUTER}
        disabled={false} onPick={() => onChange(THIS_COMPUTER)} />
      {view === null && <div style={note}>{i18nT('apps.mochi.instances.loading')}</div>}
      {view?.state === 'disabled' && <div style={note}>{i18nT('apps.mochi.instances.feature_off')}</div>}
      {view?.state === 'error' && <div style={note}>{i18nT('apps.mochi.instances.list_failed')}</div>}
      {view?.state === 'inactive' && (
        <div style={{ ...note, color: 'var(--danger)' }}>{i18nT('apps.mochi.instances.needs_restart')}</div>
      )}
      {view && visibleCrews(view.gateways, value).map((crew) => {
        const selected = value === crew.id
        const usable = crew.connected && crew.appEnabled !== false
        return (
          <Row key={crew.id} label={crew.name} sub={stateText(crew)} selected={selected}
            disabled={!usable && !selected} onPick={() => onChange(crew.id)} />
        )
      })}
      <div style={{ ...small, marginTop: 8 }}>{i18nT('apps.mochi.instances.switch_note')}</div>
      {value !== '' && value !== THIS_COMPUTER && (
        <div style={{ ...small, marginTop: 6 }}>{i18nT('apps.mochi.instances.host_disable_note')}</div>
      )}
    </>
  )
}
