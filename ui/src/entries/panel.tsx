/**
 * The chat window: the dashboard's own chat on Mochi's, under Mochi's title bar,
 * with the pinned files and the watch list beside it.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useAppEvents } from '@kirocrew/app-sdk'
import { Ellipsis, LayoutDashboard, Palette, RotateCcw, Settings, Trash2, X } from 'lucide-react'
import { getPetState } from '../api'
import { useChatState, type ChatState } from '../chatState'
import { DEFAULT_PET_NAME, resolvePetName } from '../builtinPacks'
import { desktopBridge, onChange } from '../desktop/bridge'
import { WindowRoot } from '../desktop/WindowRoot'
import { i18nT } from '../host/i18n'
import { moodLabel, stateLabel } from '../i18nKeys'
import { Menu, MenuLine, MenuRow } from '../Menu'
import { getMochiConfig } from '../mochiApi'
import { Chat } from '../panel/Chat'
import { CHAT, useChatActions } from '../panel/chat'
import { Messages } from '../panel/Messages'
import { PinnedRail } from '../panel/PinnedRail'
import { ResetDialog } from '../panel/ResetDialog'
import { usePins } from '../panel/usePins'
import { useWatches } from '../panel/useWatches'
import { WatchRail } from '../panel/WatchRail'
import { isFinished } from '../panel/watchText'
import { PanelErrorBoundary } from '../PanelErrorBoundary'

function usePetName(): string {
  const [name, setName] = useState(DEFAULT_PET_NAME)
  useEffect(() => {
    let alive = true
    const read = async () => {
      const config = await getMochiConfig()
      if (alive && config) setName(resolvePetName(config))
    }
    void read()
    const off = onChange('settings', () => void read())
    return () => {
      alive = false
      off()
    }
  }, [])
  return name
}

/** The chat's own state comes before the backend's, as on the pet. */
function chatWord(chat: ChatState): string | null {
  switch (chat) {
    case 'running': return stateLabel('working')
    case 'approval': return stateLabel('approval_pending')
    case 'question': return i18nT('pages.chatSidebar.needs_your_answer')
    case 'error': return stateLabel('error')
    default: return null
  }
}

/** What the pet does and how it feels, in words. */
function usePetWords(): () => string {
  const chat = useChatState()
  const [pet, setPet] = useState({ state: 'offline', mood: 'neutral', peeking: false })
  useEffect(() => {
    let alive = true
    getPetState().then(({ state, mood }) => { if (alive) setPet((p) => ({ ...p, state, mood: mood || 'neutral' })) }, () => {})
    return () => { alive = false }
  }, [])
  const chatWas = useRef(chat)
  useEffect(() => {
    // The backend's own word that the turn ended is on the way.
    if (chat === 'idle' && chatWas.current !== 'idle') setPet((p) => (p.state === 'offline' ? p : { ...p, state: 'idle' }))
    chatWas.current = chat
  }, [chat])
  const arg = (data: unknown) => String((data as { args?: unknown[] } | null)?.args?.[0] ?? '')
  useAppEvents('pet:state-change', (data) => { if (arg(data)) setPet((p) => ({ ...p, state: arg(data) })) })
  useAppEvents('mochi:mood', (data) => setPet((p) => ({ ...p, mood: arg(data) || 'neutral' })))
  useAppEvents('mochi:peeking', (data) => setPet((p) => ({ ...p, peeking: (data as { peeking?: unknown } | null)?.peeking === true })))
  return () => {
    const { state, mood, peeking } = pet
    const shown = peeking && state === 'idle' ? 'peeking' : peeking && state === 'thinking' ? 'peekThinking' : state
    return ` \u00b7 ${chatWord(chat) ?? stateLabel(shown)}${mood === 'neutral' ? '' : ` \u00b7 ${moodLabel(mood)}`}`
  }
}

type Rail = 'pins' | 'watches'

export default function PanelWindow() {
  const name = usePetName()
  const petWords = usePetWords()
  const [rail, setRail] = useState<Rail | null>(null)
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null)
  const [resetting, setResetting] = useState(false)
  /** What was not done, until it is put away. */
  const [notice, setNotice] = useState('')
  const pins = usePins(() => setNotice(i18nT('apps.mochi.errors.save')))
  const watches = useWatches()
  const { remove } = useChatActions()
  const closeMenu = useCallback(() => setMenu(null), [])
  const closeRail = useCallback(() => setRail(null), [])

  const show = (next: Rail) => {
    setRail((open) => (open === next ? null : next))
    void (next === 'pins' ? pins : watches).reread()
  }
  const pick = (action: () => void) => () => {
    closeMenu()
    action()
  }
  const deleteChat = () => { remove().catch(() => setNotice(i18nT('apps.mochi.deleteHistory.failed'))) }

  const toggle = (which: Rail, label: string, title: string, empty = false) => (
    <button type="button" className="mochi-window-toggle" aria-pressed={rail === which} aria-label={title} title={title}
      style={{ opacity: empty && rail !== which ? 0.5 : 1 }} onClick={() => show(which)}>{label}</button>
  )
  const watching = Array.isArray(watches.items) ? watches.items.filter((item) => !isFinished(item)).length : 0
  const railTitle = rail === 'pins' ? i18nT('apps.mochi.chatPanel.pinned_files') : i18nT('apps.mochi.watchPanel.title')

  return (
    <WindowRoot
      title={() => <><b>{name}</b><span style={{ color: 'var(--text-muted)' }}>{petWords()}</span></>}
      tools={() => (
        <>
          {toggle('pins', i18nT('apps.mochi.chatPanel.pins'), i18nT('apps.mochi.chatPanel.pinned_files'), !(Array.isArray(pins.pins) && pins.pins.length > 0))}
          {toggle('watches', i18nT('apps.mochi.chatPanel.watchlist'), i18nT('apps.mochi.watchPanel.title'))}
          <button type="button" aria-haspopup="menu" aria-expanded={menu !== null} aria-label={i18nT('components.chatInput.more_actions')}
            onClick={(e) => {
              const box = e.currentTarget.getBoundingClientRect()
              setMenu({ x: box.right, y: box.bottom })
            }}><Ellipsis size={14} /></button>
        </>
      )}
    >
      {() => (
        <>
          <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
            <Messages name={name} />
            <div style={{ flex: 1, minHeight: 0 }}>
              <PanelErrorBoundary><Chat /></PanelErrorBoundary>
            </div>
          </div>
          {rail && (
            <section className="mochi-rail" aria-label={railTitle} style={{
              position: 'absolute', insetBlock: 0, insetInlineEnd: 0, zIndex: 10, width: rail === 'pins' ? 200 : 300, maxWidth: '100%',
              display: 'flex', flexDirection: 'column', background: 'var(--bg)', borderInlineStart: '1px solid var(--border)',
              boxShadow: '-8px 0 24px var(--shadow)',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderBottom: '1px solid var(--border)', fontSize: 12, fontWeight: 600 }}>
                {railTitle}
                {rail === 'watches' && watching > 0 && (
                  <span style={{ padding: '0 5px', borderRadius: 8, background: 'var(--accent)', color: 'var(--accent-text)', fontSize: 9, lineHeight: '16px' }}>{watching}</span>
                )}
                <button type="button" aria-label={i18nT('apps.mochi.watchPanel.close')} onClick={closeRail} style={{
                  marginInlineStart: 'auto', display: 'flex', padding: 2, border: 'none', background: 'none', color: 'var(--text-muted)', cursor: 'pointer',
                }}><X size={13} /></button>
              </div>
              <div style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
                {rail === 'pins'
                  ? <PinnedRail pins={pins.pins} name={name} onSeen={pins.seen} onUnpin={pins.unpin} />
                  : <WatchRail items={watches.items} name={name} onUpdate={watches.update} onClear={watches.clearFinished} onFailed={setNotice} onClose={closeRail} />}
              </div>
            </section>
          )}
          {notice && (
            <div role="alert" style={{
              position: 'absolute', insetInline: 8, top: 8, zIndex: 20, display: 'flex', alignItems: 'center', gap: 8, padding: '6px 10px',
              borderRadius: 8, border: '1px solid var(--danger)', background: 'var(--bg-elevated)', color: 'var(--danger)', fontSize: 12,
            }}>
              <span style={{ flex: 1 }}>{notice}</span>
              <button type="button" aria-label={i18nT('apps.mochi.chatPanel.dismiss')} onClick={() => setNotice('')} style={{
                display: 'flex', padding: 0, border: 'none', background: 'none', color: 'inherit', cursor: 'pointer',
              }}><X size={12} /></button>
            </div>
          )}
          {menu && (
            <Menu at={menu} onClose={closeMenu}>
              <MenuRow label={i18nT('apps.mochi.menu.settings')} Icon={Settings} onPick={pick(() => desktopBridge()?.open('settings'))} />
              <MenuRow label={i18nT('apps.mochi.menu.gallery')} Icon={Palette} onPick={pick(() => desktopBridge()?.open('avatar'))} />
              <MenuRow label={i18nT('apps.mochi.menu.dashboard')} Icon={LayoutDashboard} onPick={pick(() => { void desktopBridge()?.showSession?.(CHAT) })} />
              <MenuLine />
              <MenuRow label={i18nT('apps.mochi.menu.delete_history')} Icon={Trash2} danger onPick={pick(deleteChat)} />
              <MenuRow label={i18nT('apps.mochi.menu.reset_mochi', { name })} Icon={RotateCcw} danger onPick={pick(() => setResetting(true))} />
            </Menu>
          )}
          {resetting && <ResetDialog name={name} onClose={() => setResetting(false)} />}
        </>
      )}
    </WindowRoot>
  )
}
