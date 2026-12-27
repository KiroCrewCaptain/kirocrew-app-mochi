/**
 * Plays one row of a sprite sheet, as the dashboard's renderer of the same name.
 * `onError` must keep its identity: a new one restarts the clip.
 */
import React, { useEffect, useRef } from 'react'

interface SpriteRendererProps {
  src: string
  frameWidth: number
  frameHeight: number
  fps?: number
  displaySize?: number
  totalFrames?: number
  /** The row of the sheet to play, from 0. */
  row?: number
  /** `false` draws the first frame and stops. */
  playing?: boolean
  /** The sheet cannot be drawn. */
  onError?: () => void
}

/** A wider row is refused: finding its last frame reads each one back from the canvas. */
const MAX_FRAMES_PER_ROW = 512

const SpriteRendererInner: React.FC<SpriteRendererProps> = ({
  src, frameWidth, frameHeight, fps = 8, displaySize, totalFrames, row = 0, playing = true, onError,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const rafRef = useRef(0)
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const frameRef = useRef(0)
  const lastTimeRef = useRef(0)

  useEffect(() => {
    if (
      !(Number.isFinite(frameWidth) && frameWidth >= 1)
      || !(Number.isFinite(frameHeight) && frameHeight >= 1)
    ) {
      onError?.()
      return
    }
    const img = new Image()
    img.src = src
    frameRef.current = 0
    lastTimeRef.current = 0
    const sy = Math.max(0, row) * frameHeight

    const onLoad = () => {
      if (sy + frameHeight > img.naturalHeight || frameWidth > img.naturalWidth) {
        onError?.()
        return
      }
      const canvas = canvasRef.current
      if (!canvas) return
      const ctx = canvas.getContext('2d')
      if (!ctx) return

      const maxFrames = totalFrames || Math.floor(img.naturalWidth / frameWidth)
      if (maxFrames > MAX_FRAMES_PER_ROW) {
        onError?.()
        return
      }
      // Skip the empty frames at the end of the row.
      let frames = maxFrames
      if (!totalFrames) {
        const testCanvas = document.createElement('canvas')
        testCanvas.width = frameWidth
        testCanvas.height = frameHeight
        const tctx = testCanvas.getContext('2d', { willReadFrequently: true })!
        for (let i = maxFrames - 1; i > 0; i--) {
          tctx.clearRect(0, 0, frameWidth, frameHeight)
          tctx.drawImage(img, i * frameWidth, sy, frameWidth, frameHeight, 0, 0, frameWidth, frameHeight)
          const data = tctx.getImageData(0, 0, frameWidth, frameHeight).data
          let hasContent = false
          for (let p = 3; p < data.length; p += 16) {
            if (data[p] > 10) { hasContent = true; break }
          }
          if (hasContent) { frames = i + 1; break }
        }
      }
      if (frames < 1) frames = 1

      const interval = 1000 / fps
      const drawFrame = () => {
        ctx.clearRect(0, 0, frameWidth, frameHeight)
        ctx.drawImage(img, frameRef.current * frameWidth, sy, frameWidth, frameHeight, 0, 0, frameWidth, frameHeight)
        frameRef.current = (frameRef.current + 1) % frames
      }

      if (frames === 1 || !playing) {
        drawFrame()
        return
      }

      // Wake at the clip's rate, not at the display's.
      const animate = (time: number) => {
        rafRef.current = 0
        if (time - lastTimeRef.current >= interval) {
          lastTimeRef.current = time
          drawFrame()
        }
        const wait = Math.max(0, interval - (performance.now() - lastTimeRef.current))
        timerRef.current = setTimeout(() => {
          rafRef.current = requestAnimationFrame(animate)
        }, wait)
      }
      rafRef.current = requestAnimationFrame(animate)
    }

    const onFail = () => onError?.()
    img.addEventListener('load', onLoad)
    img.addEventListener('error', onFail)
    return () => {
      img.removeEventListener('load', onLoad)
      img.removeEventListener('error', onFail)
      cancelAnimationFrame(rafRef.current)
      clearTimeout(timerRef.current)
    }
  }, [src, frameWidth, frameHeight, fps, totalFrames, row, playing, onError])

  const dw = displaySize || frameWidth
  const dh = displaySize || frameHeight
  return <canvas ref={canvasRef} width={frameWidth} height={frameHeight} style={{ width: dw, height: dh, imageRendering: 'pixelated' }} />
}

export const SpriteRenderer = React.memo(SpriteRendererInner)
