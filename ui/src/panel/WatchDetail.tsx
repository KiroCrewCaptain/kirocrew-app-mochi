/** One watched item: what it is, what can be changed, and what the checks found. */
import { useId, useState, type ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'
import type { UpdateWatchItemParams } from '../api'
import { fmtDateFields } from '../host/format'
import { i18nT } from '../host/i18n'
import { watchKindLabel, watchPriorityLabel, watchStatusLabel } from '../i18nKeys'
import { MIN_CHECK_INTERVAL_MINS, type WatchItem, type WatchPriority } from '../shared/watchlistTypes'
import { ago, countdown, isFinished, isTimed } from './watchText'

/** Finish an item, stop watching it, or watch a finished one again. */
export function WatchActions({ item, onUpdate }: { item: WatchItem; onUpdate: (change: UpdateWatchItemParams) => void }) {
  const action = (label: string, color: string, status: 'done' | 'cancelled' | 'watching') => (
    <button type="button" onClick={() => onUpdate({ id: item.id, status })} style={{
      padding: '3px 10px', border: 'none', borderRadius: 4, fontSize: 11, fontWeight: 500, cursor: 'pointer',
      color, background: `color-mix(in srgb, ${color} 12%, transparent)`,
    }}>{label}</button>
  )
  if (isFinished(item)) return isTimed(item) ? null : action(i18nT('apps.mochi.watchPanel.reopen'), 'var(--accent)', 'watching')
  return (
    <span style={{ display: 'flex', gap: 6 }}>
      {action(i18nT('apps.mochi.watchPanel.complete'), 'var(--success)', 'done')}
      {action(i18nT('apps.mochi.mochiPage.stop_watching'), 'var(--danger)', 'cancelled')}
    </span>
  )
}

const UNITS = { min: 1, hr: 60, day: 1440 } as const
type Unit = keyof typeof UNITS

/** The largest unit that shows *mins* whole. */
const unitOf = (mins: number): Unit => (mins >= 1440 && mins % 1440 === 0 ? 'day' : mins >= 60 && mins % 60 === 0 ? 'hr' : 'min')

const caption = { display: 'block', marginBottom: 4, fontSize: 11, fontWeight: 500, color: 'var(--text-muted)' }
const box = {
  width: '100%', padding: '6px 8px', border: '1px solid var(--border)', borderRadius: 6,
  background: 'var(--bg-input)', color: 'var(--text)', fontSize: 12, fontFamily: 'inherit', outline: 'none',
}
const line = <div style={{ height: 1, background: 'var(--border)', margin: '10px 0' }} />

function When({ item, now }: { item: WatchItem; now: number }) {
  const at = isTimed(item) ? item.triggerAt : item.nextCheckAfter
  if (isFinished(item) || !at) return null
  const { text, overdue } = countdown(at, now)
  const day = new Date(at).toDateString() === new Date(now).toDateString() ? {} : { month: 'short', day: 'numeric' } as const
  return (
    <div style={{ marginBottom: 12, padding: '10px 12px', borderRadius: 8, background: 'var(--bg-input)', borderInlineStart: `3px solid ${overdue ? 'var(--danger)' : 'var(--accent)'}` }}>
      <div style={caption}>{isTimed(item) ? i18nT('apps.mochi.watchPanel.field.trigger_at') : i18nT('apps.mochi.watchPanel.field.next_check')}</div>
      <span style={{ fontSize: 14, fontWeight: 600, color: overdue ? 'var(--danger)' : 'var(--accent)' }}>{text}</span>
      <span style={{ marginInlineStart: 8, fontSize: 12, color: 'var(--text-muted)' }}>{fmtDateFields(at, { hour: '2-digit', minute: '2-digit', ...day })}</span>
    </div>
  )
}

function History({ item, now }: { item: WatchItem; now: number }) {
  const [all, setAll] = useState(false)
  const history = item.history ?? []
  if (history.length === 0) return null
  const changed = history.filter((entry) => entry.changed)
  const shown = [...(all ? history : changed)].reverse()
  return (
    <>
      {line}
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
        <span style={caption}>{i18nT('apps.mochi.watchPanel.field.history')}</span>
        {history.length > changed.length && (
          <button type="button" onClick={() => setAll((was) => !was)} style={{ padding: 0, border: 'none', background: 'none', color: 'var(--accent)', fontSize: 10, cursor: 'pointer' }}>
            {all ? i18nT('apps.mochi.watchPanel.history.show_changes') : i18nT('apps.mochi.watchPanel.history.show_all', { count: history.length })}
          </button>
        )}
      </div>
      {shown.length === 0 && <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{i18nT('apps.mochi.watchPanel.history.no_changes')}</div>}
      {shown.map((entry, i) => (
        <div key={i} style={{ marginBottom: 3, padding: '6px 10px', borderRadius: 6, background: 'var(--bg-input)', fontSize: 12, lineHeight: 1.5, overflowWrap: 'anywhere' }}>
          <span style={{ marginInlineEnd: 8, fontSize: 11, color: 'var(--text-muted)' }}>{ago(entry.checkedAt, now)}</span>
          {entry.result}
        </div>
      ))}
    </>
  )
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '6px 0', fontSize: 12 }}>
      <span style={{ flexShrink: 0, color: 'var(--text-muted)' }}>{label}</span>
      <span style={{ minWidth: 0, textAlign: 'end', fontWeight: 500, overflowWrap: 'anywhere' }}>{children}</span>
    </div>
  )
}

/** *onUpdate* answers whether the change was stored; an edit that was not stays in the form. */
export function WatchDetail({ item, onBack, onUpdate }: {
  item: WatchItem
  onBack: () => void
  onUpdate: (change: UpdateWatchItemParams) => Promise<boolean>
}) {
  const id = useId()
  const [draft, setDraft] = useState<Pick<UpdateWatchItemParams, 'notes' | 'priority' | 'checkIntervalMins'>>({})
  const [unit, setUnit] = useState<Unit>(() => unitOf(item.checkIntervalMins))
  const now = Date.now()
  const edited = Object.keys(draft).length > 0
  const mins = draft.checkIntervalMins ?? item.checkIntervalMins

  const save = async () => {
    const saving = draft
    if (await onUpdate({ id: item.id, ...saving })) setDraft((typed) => (typed === saving ? {} : typed))
  }
  return (
    <div style={{ padding: '10px 14px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
        <button type="button" onClick={onBack} style={{ display: 'flex', alignItems: 'center', gap: 4, padding: 0, border: 'none', background: 'none', color: 'var(--text-muted)', fontSize: 12, cursor: 'pointer' }}>
          <ArrowLeft size={13} /> {i18nT('apps.mochi.watchPanel.back')}
        </button>
        <WatchActions item={item} onUpdate={(change) => { void onUpdate(change).then((stored) => { if (stored) onBack() }) }} />
      </div>
      <div style={{ marginBottom: 6, fontSize: 15, fontWeight: 600, lineHeight: 1.3 }}>{item.label}</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
        {[watchKindLabel(item.kind), watchStatusLabel(item.status), watchPriorityLabel(item.priority)].map((text, i) => (
          <span key={i} style={{ padding: '2px 8px', borderRadius: 4, fontSize: 11, background: 'var(--bg-input)', color: 'var(--text-muted)' }}>{text}</span>
        ))}
      </div>
      <When item={item} now={now} />

      <label htmlFor={`${id}-notes`} style={caption}>{i18nT('apps.mochi.watchPanel.field.notes')}</label>
      <textarea id={`${id}-notes`} value={draft.notes ?? item.notes ?? ''} rows={3}
        onChange={(e) => setDraft((d) => ({ ...d, notes: e.target.value }))} style={{ ...box, resize: 'vertical', marginBottom: 10 }} />
      <div style={{ display: 'flex', gap: 10, marginBottom: 10 }}>
        <div style={{ flex: 1 }}>
          <label htmlFor={`${id}-priority`} style={caption}>{i18nT('apps.mochi.watchPanel.field.priority')}</label>
          <select id={`${id}-priority`} value={draft.priority ?? item.priority}
            onChange={(e) => setDraft((d) => ({ ...d, priority: e.target.value as WatchPriority }))} style={box}>
            {(['high', 'normal', 'low'] as const).map((p) => <option key={p} value={p}>{watchPriorityLabel(p)}</option>)}
          </select>
        </div>
        {!isTimed(item) && (
          <div style={{ flex: 1 }}>
            <label htmlFor={`${id}-interval`} style={caption}>{i18nT('apps.mochi.watchPanel.field.interval')}</label>
            <div style={{ display: 'flex', gap: 4 }}>
              <input id={`${id}-interval`} type="number" min={unit === 'min' ? MIN_CHECK_INTERVAL_MINS : 1}
                value={Math.round(mins / UNITS[unit]) || 1}
                onChange={(e) => {
                  const typed = Math.max(1, parseInt(e.target.value, 10) || 1) * UNITS[unit]
                  setDraft((d) => ({ ...d, checkIntervalMins: Math.max(MIN_CHECK_INTERVAL_MINS, typed) }))
                }} style={{ ...box, width: 56 }} />
              <div style={{ display: 'flex', borderRadius: 4, overflow: 'hidden', border: '1px solid var(--border)' }}>
                {(Object.keys(UNITS) as Unit[]).map((u) => (
                  <button key={u} type="button" aria-pressed={unit === u} onClick={() => setUnit(u)} style={{
                    padding: '4px 7px', border: 'none', fontSize: 10, fontWeight: 600, cursor: 'pointer',
                    background: unit === u ? 'var(--accent)' : 'transparent', color: unit === u ? 'var(--accent-text)' : 'var(--text-muted)',
                  }}>{u}</button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
      <button type="button" onClick={() => void save()} disabled={!edited} style={{
        width: '100%', padding: '7px 0', border: 'none', borderRadius: 6, fontSize: 12, fontWeight: 600,
        cursor: edited ? 'pointer' : 'default', opacity: edited ? 1 : 0.5,
        background: edited ? 'var(--accent)' : 'var(--bg-input)', color: edited ? 'var(--accent-text)' : 'var(--text-muted)',
      }}>{i18nT('apps.mochi.watchPanel.save')}</button>

      {line}
      <Fact label={i18nT('apps.mochi.watchPanel.field.target')}>{item.target}</Fact>
      {!isTimed(item) && (
        <>
          <Fact label={i18nT('apps.mochi.watchPanel.field.last_result')}>{item.lastResult || '-'}</Fact>
          <Fact label={i18nT('apps.mochi.watchPanel.field.last_checked')}>{item.lastChecked ? ago(item.lastChecked, now) : '-'}</Fact>
          <Fact label={i18nT('apps.mochi.watchPanel.field.check_count')}>{item.checkCount}</Fact>
        </>
      )}
      <History item={item} now={now} />
    </div>
  )
}
