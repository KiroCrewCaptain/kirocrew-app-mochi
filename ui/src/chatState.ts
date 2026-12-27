/** What Mochi's chat does, for the pet and the chat window alike. */
import { useEffect, useRef, useState } from 'react'
import * as sdk from '@kirocrew/app-sdk'
import type { ChatActivity } from '@kirocrew/app-sdk'
import { CHAT } from './panel/chat'

/** An error passes after this long, as one the backend sets does. */
export const ERROR_MS = 3000

// Picked once, so a render never changes which hooks run. A host below level 125 has none.
const useActivity: (slotKey: string) => ChatActivity = 'useChatActivity' in sdk ? sdk.useChatActivity : () => 'idle'

/** `error`: a turn that was seen here has just failed. An old failure reads `idle`. */
export type ChatState = 'idle' | 'running' | 'approval' | 'question' | 'error'

export function useChatState(): ChatState {
  const activity = useActivity(CHAT)
  const [state, setState] = useState<ChatState>('idle')
  const sawTurn = useRef(false)
  useEffect(() => {
    if (activity !== 'failed') {
      if (activity !== 'idle') sawTurn.current = true
      setState(activity)
      return
    }
    setState(sawTurn.current ? 'error' : 'idle')
    sawTurn.current = false
    const timer = setTimeout(() => setState('idle'), ERROR_MS)
    return () => clearTimeout(timer)
  }, [activity])
  return state
}
