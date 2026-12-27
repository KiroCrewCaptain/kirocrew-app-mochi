/** What Mochi keeps an eye on, followed while it changes. A write that fails changes nothing on screen. */
import { useCallback, useEffect, useState } from 'react'
import { useAppEvents } from '@kirocrew/app-sdk'
import { clearFinishedWatches, getWatchlist, updateWatchlist, type UpdateWatchItemParams } from '../api'
import type { WatchItem } from '../shared/watchlistTypes'

export function useWatches() {
  const [items, setItems] = useState<WatchItem[] | 'failed' | null>(null)

  const reread = useCallback(async () => {
    try {
      const { items: read } = await getWatchlist()
      setItems(read)
    } catch {
      setItems((before) => (Array.isArray(before) ? before : 'failed'))
    }
  }, [])
  useEffect(() => { void reread() }, [reread])

  useAppEvents('mochi:watchlist-changed', (data) => {
    const next = (data as { items?: unknown } | null)?.items
    if (Array.isArray(next)) setItems(next as WatchItem[])
  })

  /** Rejects when it was not stored. */
  const update = useCallback(async (change: UpdateWatchItemParams) => {
    const { items: stored } = await updateWatchlist({ update: [change] })
    setItems(stored)
  }, [])
  const clearFinished = useCallback(async () => {
    await clearFinishedWatches()
    await reread()
  }, [reread])
  return { items, reread, update, clearFinished }
}
