/** Mochi's chat: one of the person's own, kept under one key, that Mochi's agent answers. */
import { useCallback } from 'react'
import { useChatLauncher } from '@kirocrew/app-sdk'

export const CHAT = 'mochi'
const AGENT = 'mochi'

/** What the App Kit lets this app do to that chat besides showing it. */
export function useChatActions() {
  const { createChat, requestDelete } = useChatLauncher()

  /** Make the chat, or open the one that was closed. Rejects when the gateway refuses. */
  const open = useCallback(async () => {
    if (!createChat) throw new Error('this Kiro Crew cannot open the chat')
    await createChat({ slotKey: CHAT, agent: AGENT })
  }, [createChat])

  /** The dashboard asks the person first. `kept`: they said no. Rejects when it was not deleted. */
  const remove = useCallback(async (): Promise<'deleted' | 'kept'> => {
    if (!requestDelete) throw new Error('this Kiro Crew cannot delete the chat')
    return requestDelete({ slotKey: CHAT })
  }, [requestDelete])

  return { open, remove }
}
