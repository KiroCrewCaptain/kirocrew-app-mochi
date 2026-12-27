/**
 * What Mochi wrote for the chat on its own (a briefing, the result of a watch), above
 * the chat: an app cannot add a line to a chat of the person's. Newest last.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useAppEvents } from '@kirocrew/app-sdk'
import { MarkdownRenderer } from '@kirocrew/app-sdk/ui'
import { X } from 'lucide-react'
import { getMochiMessages, type MochiMessage } from '../api'
import { onChange } from '../desktop/bridge'
import { fmtDateFields } from '../host/format'
import { i18nT } from '../host/i18n'
import { PanelErrorBoundary } from '../PanelErrorBoundary'
import { followLink } from './Chat'

/** The times of the messages that were put away, on this computer. */
const PUT_AWAY = 'mochi:messages-put-away'

function readPutAway(): number[] {
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(PUT_AWAY) ?? '[]')
    return Array.isArray(stored) ? stored.filter((t): t is number => typeof t === 'number') : []
  } catch {
    return []
  }
}

function writePutAway(times: number[]): void {
  try {
    window.localStorage.setItem(PUT_AWAY, JSON.stringify(times))
  } catch { /* They come back with the next window. */ }
}

const isMessage = (m: unknown): m is MochiMessage => {
  const { content, timestamp } = (m ?? {}) as Partial<MochiMessage>
  return typeof content === 'string' && content !== '' && typeof timestamp === 'number'
}

function useMessages() {
  const [messages, setMessages] = useState<MochiMessage[]>([])
  const add = useCallback((more: MochiMessage[]) => setMessages((before) => {
    const away = readPutAway()
    const known = new Set([...away, ...before.map((m) => m.timestamp)])
    const fresh = more.filter((m) => !known.has(m.timestamp))
    return fresh.length > 0 ? [...before, ...fresh].sort((a, b) => a.timestamp - b.timestamp) : before
  }), [])

  useEffect(() => {
    let alive = true
    getMochiMessages().then(({ messages: kept }) => {
      if (!alive || !Array.isArray(kept)) return
      add(kept.filter(isMessage))
      // Only what can still come back needs to be remembered.
      const listed = new Set(kept.map((m) => m.timestamp))
      writePutAway(readPutAway().filter((t) => listed.has(t)))
    }, () => { /* What comes from now on still shows. */ })
    return () => { alive = false }
  }, [add])
  useAppEvents('mochi:chat-push', (data) => { if (isMessage(data)) add([data]) })

  // A reset forgets them, here too. Every other change keeps what is shown.
  useEffect(() => onChange('settings', () => {
    getMochiMessages().then(({ messages: kept }) => { if (Array.isArray(kept) && kept.length === 0) setMessages([]) }, () => {})
  }), [])

  const putAway = (timestamp: number) => {
    writePutAway([...readPutAway(), timestamp])
    setMessages((before) => before.filter((m) => m.timestamp !== timestamp))
  }
  return { messages, putAway }
}

function when(timestamp: number): string {
  const today = new Date(timestamp).toDateString() === new Date().toDateString()
  return fmtDateFields(timestamp, { hour: '2-digit', minute: '2-digit', ...(today ? {} : { month: 'short', day: 'numeric' }) })
}

export function Messages({ name }: { name: string }) {
  const { messages, putAway } = useMessages()
  const box = useRef<HTMLElement>(null)
  const newest = messages.at(-1)?.timestamp
  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight
  }, [newest])

  if (messages.length === 0) return null
  return (
    <section ref={box} aria-label={name} onClick={followLink} style={{
      flex: 'none', maxHeight: '38%', overflowY: 'auto', padding: '4px 12px', fontSize: 13,
      background: 'var(--bg-elevated)', borderBottom: '1px solid var(--border)',
    }}>
      <PanelErrorBoundary>
        {messages.map(({ content, timestamp }) => (
          <article key={timestamp} style={{ padding: '6px 0', overflowWrap: 'anywhere' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--text-muted)' }}>
              <b style={{ color: 'var(--text)' }}>{name}</b>
              <time dateTime={new Date(timestamp).toISOString()}>{when(timestamp)}</time>
              <button type="button" aria-label={i18nT('apps.mochi.petWidget.dismiss_bubble')} onClick={() => putAway(timestamp)} style={{
                marginInlineStart: 'auto', display: 'flex', padding: 2, border: 'none', background: 'none', color: 'inherit', cursor: 'pointer',
              }}><X size={12} /></button>
            </div>
            <MarkdownRenderer content={content} />
          </article>
        ))}
      </PanelErrorBoundary>
    </section>
  )
}
