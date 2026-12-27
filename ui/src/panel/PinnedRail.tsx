/** The pinned files beside the chat, by folder. A press shows the file in the system's file manager. */
import { File, Pin as PinIcon, PinOff } from 'lucide-react'
import { desktopBridge } from '../desktop/bridge'
import { i18nT } from '../host/i18n'
import type { Pin } from './usePins'

const EXTENSION_COLORS: Record<string, string> = {
  ts: '#3b82f6', tsx: '#3b82f6', js: '#eab308', jsx: '#eab308',
  py: '#22c55e', md: '#a78bfa', json: '#f97316', yaml: '#f97316', yml: '#f97316',
  css: '#ec4899', html: '#f43f5e', sh: '#6ee7b7', toml: '#fb923c',
}

/** Folder and name of a path. A Windows path is stored with its own separators. */
export function splitPath(path: string): { folder: string; name: string } {
  const parts = (/^(?:[A-Za-z]:[\\/]|\\\\)/.test(path) ? path.replace(/\\/g, '/') : path).split('/')
  const name = parts.pop() ?? ''
  return { folder: parts.join('/') || '/', name }
}

function PinnedFile({ pin, onSeen, onUnpin }: { pin: Pin; onSeen: () => void; onUnpin: () => void }) {
  const name = pin.label || splitPath(pin.path).name
  const extension = name.split('.').pop()?.toLowerCase() ?? ''
  const changed = pin.updatedAt !== undefined && !pin.deleted
  const show = () => {
    desktopBridge()?.revealFile?.(pin.path)
    if (changed) onSeen()
  }
  return (
    <div className="mochi-pin" style={{ display: 'flex', alignItems: 'center', gap: 4, borderRadius: 8, opacity: pin.deleted ? 0.35 : 1 }}>
      <button type="button" onClick={show} disabled={pin.deleted} title={pin.path} aria-label={pin.path} style={{
        flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 6, padding: '5px 0 5px 8px',
        border: 'none', background: 'none', color: 'var(--text)', fontSize: 11, textAlign: 'start',
        cursor: pin.deleted ? 'default' : 'pointer',
      }}>
        <File size={14} color={pin.deleted ? 'var(--text-muted)' : EXTENSION_COLORS[extension] ?? 'var(--accent)'} style={{ flexShrink: 0 }} />
        <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</span>
        {changed && (
          <span role="img" aria-label={i18nT('apps.mochi.mochiPage.changed')} style={{
            width: 6, height: 6, borderRadius: '50%', background: 'var(--success)', flexShrink: 0,
          }} />
        )}
      </button>
      {!pin.deleted && (
        <button type="button" className="mochi-pin-off" onClick={onUnpin}
          title={i18nT('apps.mochi.pinned.unpin')} aria-label={i18nT('apps.mochi.pinned.unpin_named', { name })}
          style={{
            display: 'flex', alignItems: 'center', gap: 3, padding: '2px 6px', border: 'none', background: 'none',
            color: 'var(--text-muted)', fontSize: 10, cursor: 'pointer',
          }}>
          <PinOff size={12} /> {i18nT('apps.mochi.pinned.unpin')}
        </button>
      )}
    </div>
  )
}

export function PinnedRail({ pins, name, onSeen, onUnpin }: {
  pins: Pin[] | 'failed' | null
  name: string
  onSeen: (path: string) => void
  onUnpin: (path: string) => void
}) {
  if (pins === null) return null
  if (pins === 'failed') {
    return <div role="alert" style={{ padding: 16, fontSize: 11, color: 'var(--danger)' }}>{i18nT('apps.mochi.error.panel_title')}</div>
  }
  if (pins.length === 0) {
    return (
      <div style={{
        height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        gap: 8, padding: 16, textAlign: 'center', fontSize: 11, lineHeight: 1.4, color: 'var(--text-muted)',
      }}>
        <PinIcon size={24} strokeWidth={1.5} />
        {i18nT('apps.mochi.pinned.empty_hint', { name })}
      </div>
    )
  }
  const folders = new Map<string, Pin[]>()
  for (const pin of pins) {
    const { folder } = splitPath(pin.path)
    folders.set(folder, [...(folders.get(folder) ?? []), pin])
  }
  return (
    <div style={{ padding: '8px 6px' }}>
      {[...folders].map(([folder, files]) => (
        <div key={folder} style={{ marginBottom: 4 }}>
          <div title={folder} style={{
            padding: '4px 8px 2px', fontSize: 10, fontWeight: 600, letterSpacing: '0.03em', textTransform: 'uppercase',
            color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          }}>{folder.split('/').pop() || '/'}</div>
          {files.map((pin) => (
            <PinnedFile key={pin.path} pin={pin} onSeen={() => onSeen(pin.path)} onUnpin={() => onUnpin(pin.path)} />
          ))}
        </div>
      ))}
    </div>
  )
}
