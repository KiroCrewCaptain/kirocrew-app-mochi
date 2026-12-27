/** The dashboard's own chat, on Mochi's. */
import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react'
import { ChatPanel, type ChatPanelStatus } from '@kirocrew/app-sdk'
import { desktopBridge } from '../desktop/bridge'
import { takePictures } from '../snip/handOver'
import { CHAT, useChatActions } from './chat'

/** A web link goes to the browser: this window opens no other. */
export function followLink(e: MouseEvent) {
  if (e.defaultPrevented) return
  const link = (e.target as Element).closest?.('a[href]')
  if (!(link instanceof HTMLAnchorElement) || link.protocol !== 'https:' || link.origin === window.location.origin) return
  e.preventDefault()
  desktopBridge()?.openExternal?.(link.href)
}

export function Chat() {
  const { open } = useChatActions()
  const [state, setState] = useState<{ opened: number; opening: boolean; error: unknown }>({ opened: 0, opening: false, error: null })
  // Opened, and never on screen since: opening it again would end the same way.
  const tried = useRef(false)

  /** Filled by the chat; it takes files from the time it is shown. */
  const attach = useRef<((files: readonly File[]) => void) | null>(null)
  const shown = useRef(false)
  const pictures = useRef<{ file: File; attached: () => void }[]>([])
  const attachPictures = useCallback(() => {
    if (!shown.current || !attach.current || pictures.current.length === 0) return
    const taken = pictures.current.splice(0)
    attach.current(taken.map(({ file }) => file))
    for (const { attached } of taken) attached()
  }, [])
  useEffect(() => takePictures((file, attached) => {
    pictures.current.push({ file, attached })
    attachPictures()
  }), [attachPictures])

  const onStatus = useCallback((status: ChatPanelStatus) => {
    shown.current = status.state === 'shown'
    if (shown.current) {
      tried.current = false
      attachPictures()
    }
    if (status.state !== 'gone') return
    if (tried.current) {
      setState((s) => ({ ...s, error: new Error('the chat is gone') }))
      return
    }
    tried.current = true
    setState((s) => ({ ...s, opening: true }))
    open().then(
      () => setState((s) => ({ opened: s.opened + 1, opening: false, error: null })),
      (error: unknown) => setState((s) => ({ ...s, error })),
    )
  }, [open, attachPictures])

  // The window's error screen, which offers to load again.
  if (state.error) throw state.error
  if (state.opening) return null
  return (
    <div role="presentation" onClick={followLink} style={{ height: '100%', isolation: 'isolate' }}>
      <ChatPanel key={state.opened} slotKey={CHAT} conversationOnly onStatus={onStatus} attachRef={attach} />
    </div>
  )
}
