/** `BroadcastChannel` in one page: happy-dom's `Blob` does not go through the real one. */
import { vi } from 'vitest'

export class FakeChannel {
  static open = new Set<FakeChannel>()
  static install() {
    FakeChannel.open.clear()
    vi.stubGlobal('BroadcastChannel', FakeChannel)
  }

  onmessage: ((e: { data: unknown }) => void) | null = null
  constructor(readonly name: string) { FakeChannel.open.add(this) }
  postMessage(data: unknown) {
    for (const other of FakeChannel.open) {
      if (other !== this && other.name === this.name) queueMicrotask(() => { if (FakeChannel.open.has(other)) other.onmessage?.({ data }) })
    }
  }
  close() { FakeChannel.open.delete(this) }
}
