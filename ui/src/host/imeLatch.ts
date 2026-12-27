/**
 * Tells a key press apart from one an input method (Chinese, Japanese, Korean) is
 * using to compose text, as the dashboard's guard does for document listeners.
 */
import { useEffect, useRef } from 'react'

/** Some browsers send the key that commits a word just after the composition ends. */
const POST_COMPOSITION_MS = 50

/** Korean has no candidate to pick, so the key after it is the person's own. */
const HANGUL = /[\uAC00-\uD7A3\u1100-\u11FF\u3130-\u318F]$/

export interface ImeLatch {
  onCompositionStart: () => void
  onCompositionEnd: (data?: string) => void
  reset: () => void
  /** `false` when the input method owns the key, which is then stopped here. */
  claimKey: (e: KeyboardEvent) => boolean
}

function createImeLatch(): ImeLatch {
  let latched = false
  let timer: ReturnType<typeof setTimeout> | undefined
  const claimKey = (e: KeyboardEvent) => {
    const composing = latched || e.isComposing || e.keyCode === 229
    if (!composing) return true
    if (!e.isComposing && e.keyCode !== 229) e.preventDefault()
    e.stopPropagation()
    return false
  }
  return {
    onCompositionStart() {
      clearTimeout(timer)
      latched = true
    },
    onCompositionEnd(data?: string) {
      if (data && HANGUL.test(data)) { clearTimeout(timer); latched = false; return }
      latched = true
      timer = setTimeout(() => { latched = false }, POST_COMPOSITION_MS)
    },
    reset() {
      clearTimeout(timer)
      latched = false
    },
    claimKey,
  }
}

/** The latch, fed by every input in the document while *enabled*. */
export function useDocumentImeLatch(enabled = true): ImeLatch {
  const latchRef = useRef<ImeLatch>()
  if (!latchRef.current) latchRef.current = createImeLatch()
  const latch = latchRef.current
  useEffect(() => {
    if (!enabled) return
    latch.reset()
    const onCompositionStart = () => latch.onCompositionStart()
    const onCompositionEnd = () => latch.onCompositionEnd()
    const onRecover = () => latch.reset()
    document.addEventListener('compositionstart', onCompositionStart, true)
    document.addEventListener('compositionend', onCompositionEnd, true)
    document.addEventListener('focusout', onRecover, true)
    return () => {
      document.removeEventListener('compositionstart', onCompositionStart, true)
      document.removeEventListener('compositionend', onCompositionEnd, true)
      document.removeEventListener('focusout', onRecover, true)
      latch.reset()
    }
  }, [enabled, latch])
  return latch
}
