/** The watch list beside the chat: the items, one of them opened, and clearing the finished ones. */
import { useCallback, useState } from 'react'
import { Eye } from 'lucide-react'
import type { UpdateWatchItemParams } from '../api'
import { i18nT } from '../host/i18n'
import { ESCAPE_PRIORITY, useEscapeLayer } from '../host/useEscapeLayer'
import { watchKindLabel } from '../i18nKeys'
import type { WatchItem } from '../shared/watchlistTypes'
import { Question } from './Question'
import { WatchActions, WatchDetail } from './WatchDetail'
import { countdown, isFinished, statusLine } from './watchText'

const DAY = 24 * 60 * 60 * 1000

function WatchRow({ item, now, onOpen, onUpdate }: {
  item: WatchItem
  now: number
  onOpen: () => void
  onUpdate: (change: UpdateWatchItemParams) => void
}) {
  const left = !isFinished(item) && item.nextCheckAfter ? countdown(item.nextCheckAfter, now) : null
  return (
    <div className="mochi-watch" style={{ borderBottom: '1px solid var(--border)', opacity: isFinished(item) ? 0.6 : 1 }}>
      <button type="button" onClick={onOpen} style={{
        display: 'block', width: '100%', padding: '8px 12px 4px', border: 'none', background: 'none',
        color: 'inherit', font: 'inherit', textAlign: 'start', cursor: 'pointer',
      }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
          <span style={{ flex: 1, fontSize: 13, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.label}</span>
          {left && <span style={{ fontSize: 11, flexShrink: 0, color: left.overdue ? 'var(--danger)' : 'var(--text-muted)' }}>{left.text}</span>}
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--text-muted)' }}>
          <span style={{ padding: '1px 6px', borderRadius: 4, fontSize: 10, fontWeight: 500, background: 'var(--bg-input)' }}>{watchKindLabel(item.kind)}</span>
          <span style={{ flex: 1, fontSize: 11, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{statusLine(item)}</span>
        </span>
      </button>
      <div className="mochi-watch-actions" style={{ padding: '0 12px 6px' }}>
        <WatchActions item={item} onUpdate={onUpdate} />
      </div>
    </div>
  )
}

const heading = { padding: '8px 12px 4px', fontSize: 10, fontWeight: 500, letterSpacing: 0.5, textTransform: 'uppercase', color: 'var(--text-muted)' } as const
const quietButton = { display: 'block', margin: '8px auto 4px', border: 'none', background: 'none', fontSize: 10, cursor: 'pointer' }

export function WatchRail({ items, name, onUpdate, onClear, onFailed, onClose }: {
  items: WatchItem[] | 'failed' | null
  name: string
  onUpdate: (change: UpdateWatchItemParams) => Promise<void>
  onClear: () => Promise<void>
  /** Hears the text to show when something was not done. */
  onFailed: (text: string) => void
  onClose: () => void
}) {
  const [openId, setOpenId] = useState<string | null>(null)
  const [showFinished, setShowFinished] = useState(false)
  const [clearing, setClearing] = useState<'no' | 'ask' | 'busy' | 'failed'>('no')
  const list = Array.isArray(items) ? items : []
  const open = list.find((item) => item.id === openId)
  const back = useCallback(() => setOpenId(null), [])
  useEscapeLayer(true, (e) => {
    // A press in the chat, or in what the dashboard opened over it, is theirs.
    const at = e.target instanceof Element ? e.target : document.body
    if (at !== document.body && !at.closest('.mochi-rail, .mochi-window-bar')) return 'yield'
    if (open) back()
    else onClose()
  }, ESCAPE_PRIORITY.panel)

  const update = async (change: UpdateWatchItemParams): Promise<boolean> => {
    try {
      await onUpdate(change)
      return true
    } catch {
      onFailed(i18nT('apps.mochi.errors.save'))
      return false
    }
  }

  if (items === null) {
    return <div style={{ padding: 24, textAlign: 'center', fontSize: 11, color: 'var(--text-muted)' }}>{i18nT('apps.mochi.gallery.loading')}</div>
  }
  if (items === 'failed') {
    return <div role="alert" style={{ padding: 16, fontSize: 11, color: 'var(--danger)' }}>{i18nT('apps.mochi.error.panel_title')}</div>
  }
  if (open) return <WatchDetail key={open.id} item={open} onBack={back} onUpdate={update} />

  const now = Date.now()
  const rows = (some: WatchItem[]) => some.map((item) => (
    <WatchRow key={item.id} item={item} now={now} onOpen={() => setOpenId(item.id)} onUpdate={(change) => void update(change)} />
  ))
  const finished = list.filter(isFinished)
  const isRecent = (item: WatchItem) => !!item.completedAt && now - new Date(item.completedAt).getTime() < DAY
  const recent = finished.filter(isRecent)
  const older = finished.filter((item) => !isRecent(item))

  const clear = async () => {
    setClearing('busy')
    try {
      await onClear()
      setShowFinished(false)
      setClearing('no')
    } catch {
      setClearing('failed')
    }
  }

  return (
    <div>
      {list.length === 0 && (
        <div style={{
          display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, padding: '48px 20px',
          textAlign: 'center', fontSize: 12, lineHeight: 1.6, color: 'var(--text-muted)',
        }}>
          <Eye size={28} />
          <span>{i18nT('apps.mochi.watchPanel.empty')}</span>
          <span style={{ fontSize: 11 }}>{i18nT('apps.mochi.watchPanel.empty_hint', { name })}</span>
        </div>
      )}
      {rows(list.filter((item) => !isFinished(item)))}
      {showFinished && recent.length > 0 && <><div style={heading}>{i18nT('apps.mochi.watchPanel.recent_completed')}</div>{rows(recent)}</>}
      {showFinished && older.length > 0 && <><div style={heading}>{i18nT('apps.mochi.watchPanel.older_completed')}</div>{rows(older)}</>}
      {finished.length > 0 && (
        <button type="button" aria-expanded={showFinished} onClick={() => setShowFinished((shown) => !shown)} style={{ ...quietButton, color: 'var(--text-muted)' }}>
          {showFinished ? i18nT('apps.mochi.watchPanel.hide_completed') : i18nT('apps.mochi.watchPanel.show_completed', { count: finished.length })}
        </button>
      )}
      {showFinished && finished.length > 0 && (
        <button type="button" onClick={() => setClearing('ask')} style={{ ...quietButton, color: 'var(--danger)' }}>
          {i18nT('apps.mochi.watchPanel.clear_completed')}
        </button>
      )}
      {clearing !== 'no' && (
        <Question
          title={i18nT('apps.mochi.watchPanel.clear_confirm_title')}
          text={clearing === 'failed' ? undefined : i18nT('apps.mochi.watchPanel.clear_confirm_desc', { count: finished.length })}
          problem={clearing === 'failed' ? i18nT('apps.mochi.watchPanel.clear_failed') : undefined}
          cancelLabel={clearing === 'failed' ? i18nT('apps.mochi.watchPanel.clear_dismiss') : i18nT('apps.mochi.watchPanel.clear_cancel')}
          confirmLabel={clearing === 'failed' ? undefined
            : clearing === 'busy' ? i18nT('apps.mochi.watchPanel.clear_working') : i18nT('apps.mochi.watchPanel.clear_confirm')}
          busy={clearing === 'busy'}
          onConfirm={() => void clear()}
          onClose={() => setClearing('no')}
        />
      )}
    </div>
  )
}
