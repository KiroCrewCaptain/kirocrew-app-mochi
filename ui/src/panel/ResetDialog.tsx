/**
 * Ask before a reset, then do it: first what Mochi keeps itself, which may be
 * refused and then leaves the chat alone, then the chat, which the dashboard asks
 * about in its own words.
 */
import { useState } from 'react'
import { announceChange } from '../desktop/bridge'
import { appFetch } from '../host/appFetch'
import { i18nT } from '../host/i18n'
import { useChatActions } from './chat'
import { Question } from './Question'

type Problem = 'failed' | 'owner_only' | 'history_kept'

async function resetMochi(): Promise<'done' | 'failed' | 'owner_only'> {
  try {
    const res = await appFetch('/api/apps/mochi/reset', { method: 'POST' })
    if (res.ok) return 'done'
    const body = (await res.json().catch(() => null)) as { code?: string } | null
    return body?.code === 'owner_only' ? 'owner_only' : 'failed'
  } catch {
    return 'failed'
  }
}

export function ResetDialog({ name, onClose }: { name: string; onClose: () => void }) {
  const { remove } = useChatActions()
  const [step, setStep] = useState<'ask' | 'busy' | 'chat'>('ask')
  const [problem, setProblem] = useState<Problem | null>(null)

  const reset = async () => {
    setStep('busy')
    setProblem(null)
    const done = await resetMochi()
    if (done !== 'done') {
      setProblem(done)
      setStep('ask')
      return
    }
    announceChange('settings')
    // This question steps aside for the dashboard's.
    setStep('chat')
    const outcome = await remove().catch(() => 'kept')
    if (outcome === 'deleted') {
      onClose()
      return
    }
    setProblem('history_kept')
    setStep('ask')
  }

  if (step === 'chat') return null
  // Refused, another try can only end the same way.
  const final = problem === 'owner_only'
  return (
    <Question
      title={i18nT('apps.mochi.reset.title', { name })}
      text={i18nT('apps.mochi.reset.desc', { name })}
      problem={problem === 'owner_only' ? i18nT('apps.mochi.reset.owner_only', { name })
        : problem === 'history_kept' ? i18nT('apps.mochi.reset.history_kept')
          : problem === 'failed' ? i18nT('apps.mochi.reset.failed', { name }) : undefined}
      cancelLabel={final ? i18nT('apps.mochi.watchPanel.close') : i18nT('apps.mochi.reset.cancel')}
      confirmLabel={final ? undefined : i18nT('apps.mochi.reset.confirm')}
      busy={step === 'busy'}
      onConfirm={() => void reset()}
      onClose={onClose}
    />
  )
}
