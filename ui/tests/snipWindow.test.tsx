/** The snip window: a picture of the screen, an area dragged over it, and its way to the chat window. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import SnipWindow from '../src/entries/snip'
import { dragBox } from '../src/snip/capture'
import { FakeChannel } from './fakeChannel'
import { answers, installHost, posts, removeHost } from './settingsHarness'

const stop = vi.fn()
const getDisplayMedia = vi.fn()
const drawn: unknown[][] = []
let encoded: Blob | null
let bridge: ReturnType<typeof installHost>

const settle = () => act(async () => { await new Promise((r) => { setTimeout(r, 0) }) })
const surface = () => screen.getByTestId('snip-surface')
const channel = () => {
  const c = new FakeChannel('mochi:snip')
  const heard: { picture?: Blob; id?: number }[] = []
  c.onmessage = ({ data }) => { heard.push(data as { picture?: Blob; id?: number }) }
  return { heard, say: async (data: unknown) => { c.postMessage(data); await settle() } }
}
async function mount() {
  const view = render(<SnipWindow />)
  await settle()
  return view
}
async function drag(from: [number, number], to: [number, number]) {
  fireEvent.mouseDown(surface(), { clientX: from[0], clientY: from[1] })
  fireEvent.mouseMove(surface(), { clientX: to[0], clientY: to[1] })
  fireEvent.mouseUp(window)
  await settle()
}

beforeEach(() => {
  bridge = installHost()
  FakeChannel.install()
  answers['POST /stat'] = {}
  encoded = new Blob(['png'], { type: 'image/png' })
  drawn.length = 0
  stop.mockClear()
  getDisplayMedia.mockReset().mockResolvedValue({ getTracks: () => [{ stop }] })
  vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { mediaDevices: { getDisplayMedia } }))
  vi.spyOn(HTMLVideoElement.prototype, 'play').mockResolvedValue(undefined)
  vi.spyOn(HTMLVideoElement.prototype, 'srcObject', 'set').mockImplementation(() => {})
  Object.defineProperties(HTMLVideoElement.prototype, {
    videoWidth: { configurable: true, get: () => 2000 }, videoHeight: { configurable: true, get: () => 1000 },
  })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: (...a: unknown[]) => { drawn.push(a.slice(1)) } } as never)
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,AA==')
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) => cb(encoded))
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ left: 100, top: 50, width: 1000, height: 500 } as DOMRect)
})
afterEach(() => {
  vi.restoreAllMocks()
  removeHost()
})

describe('the snip window', () => {
  it('stays hidden until it has a frame, then takes the display and the keyboard', async () => {
    let give = (_: unknown) => {}
    getDisplayMedia.mockReturnValue(new Promise((r) => { give = r }))
    await mount()
    await act(async () => { await new Promise((r) => { requestAnimationFrame(() => r(null)) }) })
    expect(bridge.ready).not.toHaveBeenCalled()
    await act(async () => give({ getTracks: () => [{ stop }] }))
    await settle()
    expect(bridge.ready).toHaveBeenCalledTimes(1)
    expect(bridge.setFocusable).toHaveBeenLastCalledWith(true)
    expect(bridge.setHitRegions).toHaveBeenLastCalledWith([{ x: 0, y: 0, width: window.innerWidth, height: window.innerHeight }])
    // The screen is not shared any longer.
    expect(stop).toHaveBeenCalledTimes(1)
  })

  it('asks for the pixels the screen has', async () => {
    vi.stubGlobal('devicePixelRatio', 2)
    await mount()
    expect(getDisplayMedia.mock.calls[0][0].video).toMatchObject({
      width: { ideal: window.screen.width * 2 }, height: { ideal: window.screen.height * 2 },
    })
  })

  it.each([
    ['the person or the system says no', () => getDisplayMedia.mockRejectedValue(new Error('no'))],
    ['no frame comes', () => vi.spyOn(HTMLVideoElement.prototype, 'play').mockRejectedValue(new Error('no'))],
  ])('closes unseen when %s', async (_why, arrange) => {
    arrange()
    await mount()
    expect(bridge.close).toHaveBeenCalledExactlyOnceWith()
    expect(bridge.ready).not.toHaveBeenCalled()
  })

  it('gives the dragged area, in the screen\'s own pixels, and closes once it was taken', async () => {
    const chat = channel()
    await mount()
    await drag([110, 60], [210, 110])
    expect(drawn.at(-1)).toEqual([20, 20, 200, 100, 0, 0, 200, 100])
    expect(bridge.open).toHaveBeenCalledExactlyOnceWith('panel')
    expect(chat.heard).toHaveLength(1)
    expect(chat.heard[0].picture).toBe(encoded)
    // The screen is free while the chat opens, and the picture is kept for it.
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(bridge.setHitRegions).toHaveBeenLastCalledWith([])
    expect(bridge.setFocusable).toHaveBeenLastCalledWith(false)
    expect(bridge.close).not.toHaveBeenCalled()
    await chat.say({ ask: true })
    expect(chat.heard).toHaveLength(2)
    await chat.say({ took: 1 })
    expect(bridge.close).not.toHaveBeenCalled()
    await chat.say({ took: chat.heard[0].id })
    expect(bridge.close).toHaveBeenCalledExactlyOnceWith()
    expect(posts).toEqual([['/stat', { kind: 'screenshot' }]])
  })

  it('takes no slip of the hand for a picture', async () => {
    await mount()
    await drag([110, 60], [113, 62])
    expect(bridge.open).not.toHaveBeenCalled()
    expect(screen.queryByTestId('snip-box')).toBeNull()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it.each([
    ['Escape', () => fireEvent.keyDown(document.body, { key: 'Escape' })],
    ['its button', () => fireEvent.click(screen.getByRole('button', { name: 'Cancel screen snip' }))],
  ])('closes with %s', async (_how, cancel) => {
    await mount()
    cancel()
    expect(bridge.close).toHaveBeenCalledExactlyOnceWith()
  })

  it('closes when the picture could not be made', async () => {
    encoded = null
    await mount()
    await drag([110, 60], [210, 110])
    expect(bridge.close).toHaveBeenCalledExactlyOnceWith()
    expect(bridge.open).not.toHaveBeenCalled()
  })

  it('never covers the screen for longer than 90 seconds', async () => {
    vi.useFakeTimers()
    render(<SnipWindow />)
    await act(async () => { await vi.advanceTimersByTimeAsync(89_000) })
    expect(bridge.close).not.toHaveBeenCalled()
    await act(async () => { await vi.advanceTimersByTimeAsync(1000) })
    expect(bridge.close).toHaveBeenCalledExactlyOnceWith()
    vi.useRealTimers()
  })

  it.each([
    [{ x: 5.5, y: 9 }, { x: 1.2, y: 2 }, { x: 1, y: 2, width: 5, height: 7 }],
    [{ x: 5, y: 5 }, { x: 900, y: -20 }, { x: 5, y: 0, width: 95, height: 5 }],
  ])('boxes a drag from %o to %o', (from, to, box) => {
    expect(dragBox(from, to, { width: 100, height: 50 })).toEqual(box)
  })
})
