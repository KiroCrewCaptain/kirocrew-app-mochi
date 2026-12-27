/** The files Mochi pinned, followed while they change. */
import { useCallback, useEffect, useState } from 'react'
import { useAppEvents } from '@kirocrew/app-sdk'
import { getPinned, markPinnedSeen, unpinFile, type PinnedFileEntry } from '../api'

/** `updatedAt` on a pin says that the file changed since the person looked. */
export interface Pin extends PinnedFileEntry { deleted?: boolean }

const first = <T,>(data: unknown): T | undefined => (data as { args?: T[] } | null)?.args?.[0]

/** *onFailed* hears that a pin could not be taken away. */
export function usePins(onFailed: () => void) {
  const [pins, setPins] = useState<Pin[] | 'failed' | null>(null)

  const reread = useCallback(async () => {
    try {
      const { pins: read } = await getPinned()
      setPins(read)
    } catch {
      setPins((before) => (Array.isArray(before) ? before : 'failed'))
    }
  }, [])
  useEffect(() => { void reread() }, [reread])

  useAppEvents('pinned:files-changed', (data) => {
    const next = first<Pin[]>(data)
    if (!Array.isArray(next)) return
    setPins((before) => next.map((pin) => {
      const was = Array.isArray(before) ? before.find((p) => p.path === pin.path) : undefined
      return was?.deleted ? { ...pin, deleted: true } : pin
    }))
  })
  const mark = (path: string | undefined, change: Partial<Pin>) => {
    setPins((before) => (Array.isArray(before) ? before.map((p) => (p.path === path ? { ...p, ...change } : p)) : before))
  }
  useAppEvents('pinned:file-updated', (data) => {
    const said = first<{ path: string; updatedAt: number }>(data)
    mark(said?.path, { updatedAt: said?.updatedAt, deleted: false })
  })
  useAppEvents('pinned:file-deleted', (data) => mark(first<{ path: string }>(data)?.path, { deleted: true }))

  /** The mark goes only when the backend took it. */
  const seen = (path: string) => { markPinnedSeen(path).then(() => mark(path, { updatedAt: undefined }), () => {}) }
  const unpin = (path: string) => { unpinFile(path).then(reread, onFailed) }
  return { pins, reread, seen, unpin }
}
