/** One frame of a screen, and a part of it as a picture. */

export interface Box { x: number; y: number; width: number; height: number }

const clamp = (v: number, max: number) => Math.min(Math.max(v, 0), max)

/** The whole pixels a drag from one point to the other touches, inside *bounds*. */
export function dragBox(from: { x: number; y: number }, to: { x: number; y: number }, bounds: { width: number; height: number }): Box {
  const x = clamp(Math.floor(Math.min(from.x, to.x)), bounds.width)
  const y = clamp(Math.floor(Math.min(from.y, to.y)), bounds.height)
  return {
    x, y,
    width: clamp(Math.ceil(Math.max(from.x, to.x)), bounds.width) - x,
    height: clamp(Math.ceil(Math.max(from.y, to.y)), bounds.height) - y,
  }
}

/** `null` when the person said no, the system refused, or no frame came. */
export async function captureScreen(): Promise<HTMLCanvasElement | null> {
  const scale = window.devicePixelRatio || 1
  let stream: MediaStream
  try {
    // Without a size the browser picks a smaller, softer one.
    stream = await navigator.mediaDevices.getDisplayMedia({
      video: {
        width: { ideal: Math.round(window.screen.width * scale) },
        height: { ideal: Math.round(window.screen.height * scale) },
        frameRate: { ideal: 5 },
      },
    })
  } catch {
    return null
  }
  try {
    const video = document.createElement('video')
    // Nobody pressed anything here, and a page may play only a muted video then.
    video.muted = true
    video.srcObject = stream
    await video.play()
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    canvas.getContext('2d')?.drawImage(video, 0, 0)
    return canvas
  } catch {
    return null
  } finally {
    for (const track of stream.getTracks()) track.stop()
  }
}

/** Rejects when it could not be encoded. */
export function cutOut(frame: HTMLCanvasElement, { x, y, width, height }: Box): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  canvas.getContext('2d')?.drawImage(frame, x, y, width, height, 0, 0, width, height)
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => { if (blob) resolve(blob); else reject(new Error('the picture could not be encoded')) }, 'image/png')
  })
}
