/**
 * Draws a Lottie clip, as the dashboard's renderer of the same name.
 * `onReady` and `onError` must keep their identity: a new one reloads the clip.
 */
import React, { useEffect, useRef } from 'react'
// The light player: it does not run a document's expressions, which are code.
import lottie from 'lottie-web/build/player/lottie_light'
import type { AnimationItem } from 'lottie-web'

import { referencesRemoteAsset } from './lottieSafety'
import { isValidLottie } from '../shared/appearanceTypes'

interface LottieRendererProps {
  animationData: string
  width: number
  height: number
  loop?: boolean
  autoplay?: boolean
  onReady?: () => void
  /** The clip cannot be drawn. */
  onError?: () => void
}

const LottieRendererInner: React.FC<LottieRendererProps> = ({
  animationData,
  width,
  height,
  loop = true,
  autoplay = true,
  onReady,
  onError,
}) => {
  const containerRef = useRef<HTMLDivElement>(null)
  const animRef = useRef<AnimationItem | null>(null)

  useEffect(() => {
    if (animRef.current) {
      animRef.current.destroy()
      animRef.current = null
    }

    if (!containerRef.current || !animationData) return

    // A clip destroyed before it finished building can leave its nodes behind.
    containerRef.current.replaceChildren()

    let parsed: unknown
    try {
      parsed = JSON.parse(animationData)
    } catch {
      console.error('[appearance-pack] lottie JSON parse failed', {
        bytes: animationData.length,
      })
      onError?.()
      return
    }

    if (!isValidLottie(animationData)) {
      console.error('[appearance-pack] lottie clip refused: not a Lottie document', {
        bytes: animationData.length,
      })
      onError?.()
      return
    }

    if (referencesRemoteAsset(parsed)) {
      console.error('[appearance-pack] lottie clip refused: it references a remote asset', {
        bytes: animationData.length,
      })
      onError?.()
      return
    }

    let anim: AnimationItem
    try {
      anim = lottie.loadAnimation({
        container: containerRef.current,
        renderer: 'svg',
        loop,
        autoplay,
        animationData: parsed,
      })
    } catch (err) {
      console.error('[appearance-pack] lottie clip refused: the player could not build it', {
        bytes: animationData.length,
        error: err instanceof Error ? err.message : String(err),
      })
      onError?.()
      return
    }

    animRef.current = anim

    const handleReady = () => onReady?.()
    const handleFail = () => onError?.()
    anim.addEventListener('DOMLoaded', handleReady)
    anim.addEventListener('error', handleFail)
    anim.addEventListener('data_failed', handleFail)

    return () => {
      anim.removeEventListener('DOMLoaded', handleReady)
      anim.removeEventListener('error', handleFail)
      anim.removeEventListener('data_failed', handleFail)
      anim.destroy()
      animRef.current = null
    }
  }, [animationData, loop, autoplay, onReady, onError])

  return (
    <div
      ref={containerRef}
      style={{ width, height }}
    />
  )
}

export const LottieRenderer = React.memo(LottieRendererInner)
