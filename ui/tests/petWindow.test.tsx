/** The pet's window: one copy per display, as the desktop app and the backend drive it. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import peekSvg from '../src/assets/animations/mochi_peek.svg?raw'
import idleSvg from '../src/assets/animations/mochi_idle.svg?raw'
import peekThinkingSvg from '../src/assets/animations/mochi_peek_thinking.svg?raw'
import { AnimationResolver, toDataUri } from '../src/animationResolver'
import { BUILTIN_GHOST_ID } from '../src/builtinPacks'
import PetWindow from '../src/entries/pet'
import { setLanguageOverride } from '../src/host/i18n'
import { answers, installHost, posts, refusal, removeHost, shortcut, STORED } from './settingsHarness'
import { stubAppEvent, stubChatActivity } from './stubs/app-sdk'

type Active = { active: boolean; x?: number; y?: number; dragging?: boolean }

const POSITION = 'mochi:pet-position'
const SIZE = 128
let bridge: ReturnType<typeof installPet>

/** The desktop app's side of the pet's window. */
function installPet() {
  const on = { active: new Set<(s: Active) => void>(), drag: new Set<(p: string, x?: number, y?: number) => void>(),
    shortcut: new Set<(id: string) => void>(), message: new Set<(from: string, m: unknown) => void>(), change: new Set<(id: string, open: boolean) => void>() }
  const sub = <T,>(set: Set<T>) => (cb: T) => {
    set.add(cb)
    return () => { set.delete(cb) }
  }
  const all = <A extends unknown[]>(set: Set<(...a: A) => void>) => (...a: A) => act(async () => { for (const cb of [...set]) cb(...a) })
  return Object.assign(installHost(), {
    window: 'pet', kind: 'overlay',
    onActive: sub(on.active), onDrag: sub(on.drag), onShortcut: sub(on.shortcut), onMessage: sub(on.message), onWindowChange: sub(on.change),
    beginDrag: vi.fn(), endDrag: vi.fn(), showSession: vi.fn(async () => true),
    activate: all(on.active), drag: all(on.drag), press: all(on.shortcut), hear: all(on.message), windowChange: all(on.change),
  })
}

const tick = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
const publish = (event: string, data: unknown) => act(async () => stubAppEvent(event, data))
const chat = (now: Parameters<typeof stubChatActivity>[0]) => act(async () => stubChatActivity(now))
const says = (state: string) => publish('pet:state-change', { args: [state] })
const move = (action: unknown) => publish('mochi:move', action)
const sent = (path: string) => posts.filter(([p]) => p === path).map(([, body]) => body)
const saved = () => JSON.parse(window.localStorage.getItem(POSITION) ?? 'null')
const pet = () => screen.getByRole('button', { name: /^Open chat with/ })
const spot = () => [parseFloat(pet().style.left), parseFloat(pet().style.top)]
const art = () => pet().querySelector('img')?.getAttribute('src') ?? ''
const drawn = () => decodeURIComponent(art())
const regions = () => bridge.setHitRegions.mock.lastCall?.[0]

async function mount(at: { x: number; y: number } | null = { x: 300, y: 400 }) {
  if (at) window.localStorage.setItem(POSITION, JSON.stringify(at))
  const view = render(<PetWindow />)
  await tick(50)
  await bridge.activate({ active: true })
  return view
}

const svg = (id: string) => `<svg id="${id}"/>`
function usePack(over: Record<string, unknown> = {}, art: Record<string, string> = { idle: 'robo-idle', walking: 'robo-walk', happy: 'robo-happy' }) {
  answers['GET /settings'] = { ...STORED, activeAppearance: 'robo' }
  answers['GET /packs/robo'] = {
    meta: { id: 'robo', name: 'Robo', format: 'svg' },
    states: Object.fromEntries(Object.keys(art).map((slot) => [slot, `${slot}.svg`])), moods: {}, ...over,
  }
  for (const [slot, id] of Object.entries(art)) answers[`GET /packs/robo/file/${slot}.svg`] = () => new Response(svg(id))
}

beforeEach(() => {
  vi.useFakeTimers()
  window.localStorage.clear()
  window.localStorage.setItem('mochi:chat-shown', '1')
  bridge = installPet()
  answers['GET /pet-state'] = { state: 'idle', mood: 'neutral', silentUntil: 0 }
  answers['GET /settings'] = { ...STORED, activeAppearance: 'default-mochi', colorMaps: {} }
  for (const path of ['presence', 'peeking', 'stat', 'walk-done', 'walk-distance', 'displays', 'quiet']) answers[`POST /${path}`] = {}
})
afterEach(() => {
  removeHost()
  setLanguageOverride('')
  vi.useRealTimers()
})

describe('the first time', () => {
  it('opens the chat once, from the copy that gets the pet', async () => {
    window.localStorage.removeItem('mochi:chat-shown')
    const first = render(<PetWindow />)
    await tick(50)
    expect(bridge.open).not.toHaveBeenCalled()
    await bridge.activate({ active: true })
    expect(bridge.open).toHaveBeenCalledExactlyOnceWith('panel')
    await bridge.activate({ active: false })
    await bridge.activate({ active: true })
    first.unmount()
    await mount()
    expect(bridge.open).toHaveBeenCalledTimes(1)
  })
})

describe('the copies over each display', () => {
  it('draw nothing, take no click and report nothing until one gets the pet', async () => {
    const view = render(<PetWindow />)
    expect(bridge.ready).not.toHaveBeenCalled()
    await tick(50)
    expect(bridge.ready).toHaveBeenCalledTimes(1)
    await tick(120_000)
    expect(view.container.querySelector('.mochi-overlay')?.childElementCount).toBe(0)
    expect(regions()).toEqual([])
    expect(posts).toEqual([])

    await bridge.activate({ active: true })
    expect(art()).toBe(toDataUri(idleSvg))
    await bridge.activate({ active: false })
    expect(view.container.querySelector('img')).toBeNull()
    expect(regions()).toEqual([])
  })

  it('stay out of a move, and know the state when the pet comes', async () => {
    render(<PetWindow />)
    await tick(50)
    await move({ x: 700, y: 100 })
    await says('working')
    await tick(3000)
    expect(posts).toEqual([])
    await bridge.activate({ active: true, x: 640, y: 120, dragging: false })
    expect(spot()).toEqual([640, 120])
    expect(screen.getByTitle('Mochi: working')).toBeInTheDocument()
  })

  it('render nothing in a browser tab', () => {
    removeHost()
    expect(render(<PetWindow />).container.innerHTML).toBe('')
  })

  it('tell Mochi which display the pet is on', async () => {
    await mount()
    expect(sent('/displays')).toEqual([{ activeId: 1, displays: [expect.objectContaining({ id: 1, index: 1, width: window.innerWidth })] }])
  })
})

describe('its place', () => {
  it('is where it was left on this computer', async () => {
    await mount({ x: 300, y: 400 })
    expect(spot()).toEqual([300, 400])
    expect(regions()).toEqual([{ x: 300, y: 400, width: SIZE, height: SIZE }])
  })

  it.each([null, { x: 'a' as unknown as number, y: 1 }])('is beside the chat the first time: %j', async (at) => {
    await mount(at)
    expect(spot()).toEqual([window.innerWidth - SIZE - 460, window.innerHeight - SIZE - 120])
    expect(sent('/peeking')).toEqual([{ peeking: false }])
  })

  it('is kept inside a display that is smaller now', async () => {
    await mount({ x: 9000, y: 9000 })
    expect(spot()).toEqual([window.innerWidth - SIZE, window.innerHeight - SIZE])
  })
})

describe('what it draws', () => {
  it('fades to a new state and holds one that was just shown', async () => {
    await mount()
    await says('working')
    expect(screen.getByTitle('Mochi: idle').parentElement?.style.opacity).toBe('0')
    await tick(150)
    expect(screen.getByTitle('Mochi: working').parentElement?.style.opacity).toBe('1')
    await says('idle')
    expect(screen.getByTitle('Mochi: working')).toBeInTheDocument()
    await tick(2150)
    expect(screen.getByTitle('Mochi: idle')).toBeInTheDocument()
  })

  it('shows a passing mood for three seconds and a lasting one until it is picked up', async () => {
    await mount()
    await publish('mochi:mood', { args: ['happy'] })
    expect(art()).not.toBe(toDataUri(idleSvg))
    await tick(3000)
    expect(art()).toBe(toDataUri(idleSvg))
    await publish('mochi:mood', { args: ['sleepy'] })
    await tick(10_000)
    expect(art()).not.toBe(toDataUri(idleSvg))
    fireEvent.mouseDown(pet(), { clientX: 310, clientY: 410 })
    fireEvent.mouseUp(window)
    expect(art()).toBe(toDataUri(idleSvg))
  })

  it('reads the state again every minute, for a host that does not send events', async () => {
    await mount()
    answers['GET /pet-state'] = { state: 'thinking', mood: 'neutral' }
    await tick(59_000)
    expect(screen.getByTitle('Mochi: idle')).toBeInTheDocument()
    await tick(1500)
    expect(screen.getByTitle('Mochi: thinking')).toBeInTheDocument()
  })

  it('keeps what it shows when a read fails', async () => {
    await mount()
    answers['GET /pet-state'] = refusal(503, {})
    answers['GET /settings'] = refusal(503, {})
    await tick(61_000)
    expect(screen.getByTitle('Mochi: idle')).toBeInTheDocument()
  })

  it("wears the cat's colours, and new ones at once", async () => {
    answers['GET /settings'] = { ...STORED, activeAppearance: 'default-mochi', colorMaps: { 'default-mochi': { '#E98649': '#00FF00' } } }
    await mount()
    expect(drawn()).toContain('#00FF00')
    answers['GET /settings'] = { ...STORED, petName: 'Tofu', activeAppearance: 'default-mochi', colorMaps: { 'default-mochi': { '#E98649': '#123456' } } }
    await publish('mochi:color-map-changed', {})
    expect(drawn()).toContain('#123456')
    expect(screen.getByTitle('Tofu: idle')).toBeInTheDocument()
  })

  it('faces the middle of the display, and the other way for a pack drawn facing left', async () => {
    const view = await mount({ x: Math.floor(window.innerWidth * 0.6), y: 400 })
    expect(pet().style.transform).toBe('scaleX(-1)')
    view.unmount()
    usePack({ flipX: true })
    await mount({ x: Math.floor(window.innerWidth * 0.6), y: 400 })
    expect(pet().style.transform).toBe('none')
  })
})

describe('its pack', () => {
  it('is drawn in place of the cat, with a mood before the state', async () => {
    usePack()
    await mount()
    expect(drawn()).toContain('robo-idle')
    await publish('mochi:mood', { args: ['happy'] })
    expect(drawn()).toContain('robo-happy')
  })

  it('changes with a fade when another is chosen, here or in another window', async () => {
    await mount()
    usePack()
    await bridge.hear('avatar', { changed: 'settings' })
    expect(art()).toBe(toDataUri(idleSvg))
    await tick(150)
    expect(drawn()).toContain('robo-idle')
  })

  it('is drawn again when it was edited', async () => {
    usePack()
    await mount()
    answers['GET /packs/robo/file/idle.svg'] = () => new Response(svg('robo-new'))
    await publish('mochi:gallery-packs-changed', { args: [{ packId: 'robo' }] })
    expect(drawn()).toContain('robo-new')
  })

  it.each([['has no idle art', () => usePack({}, { walking: 'w' })], ['cannot be read', () => {
    usePack()
    answers['GET /packs/robo'] = refusal(500, {})
  }]])('leaves the cat, says so once, and is tried again when it %s', async (_case, broken) => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    broken()
    await mount()
    await tick(61_000)
    expect(error).toHaveBeenCalledExactlyOnceWith('[mochi-pet] the chosen pack has no idle art to draw', 'robo')
    expect(art()).toBe(toDataUri(idleSvg))
    usePack()
    await tick(60_500)
    expect(drawn()).toContain('robo-idle')
  })

  it('may be a sprite sheet or a Lottie clip', async () => {
    usePack({ states: { idle: 'idle.png' }, sprite: { frameWidth: 64, frameHeight: 64, fps: 12 } }, {})
    answers['GET /packs/robo/file/idle.png'] = () => new Response(new Uint8Array([1, 2]))
    const view = await mount()
    expect(pet().querySelector('canvas')).not.toBeNull()
    view.unmount()
    answers['GET /settings'] = { ...STORED, activeAppearance: BUILTIN_GHOST_ID }
    await mount()
    expect(pet().querySelector('canvas, img')).toBeNull()
    expect(pet().style.transform).toBe('scaleX(-1)')
  })
})

describe('at a side of the display', () => {
  it('it peeks, also while it thinks, and shows an error as it is', async () => {
    await mount({ x: 0, y: 400 })
    expect(art()).toBe(toDataUri(peekSvg))
    expect(sent('/peeking')).toEqual([{ peeking: true }])
    await bridge.activate({ active: false })
    await bridge.activate({ active: true })
    expect(sent('/peeking')).toEqual([{ peeking: true }, { peeking: true }])
    await says('thinking')
    await tick(150)
    expect(art()).toBe(toDataUri(peekThinkingSvg))
    await says('error')
    await tick(2150)
    expect(art()).not.toBe(toDataUri(peekSvg))
  })

  it.each([[0, -60], [9000, 60]])('a pack without a peek goes behind it with its own art (x %i)', async (x, shift) => {
    usePack()
    await mount({ x, y: 400 })
    expect(pet().style.transform).toContain(`translateX(${shift}px)`)
    expect(drawn()).toContain('robo-idle')
    expect(regions()[0].x).toBe(spot()[0] + shift)
  })
})

it('says that it no longer peeks when its display was unplugged and it is in the open on another', async () => {
  // The copy on the display that stays. The one that said "peeking" is gone.
  render(<PetWindow />)
  await tick(50)
  await bridge.activate({ active: false })
  expect(sent('/peeking')).toEqual([])
  await bridge.activate({ active: true, x: 300, y: 400 })
  expect(sent('/peeking')).toEqual([{ peeking: false }])
})

describe('what it says', () => {
  const notify = (summary: unknown, sticky?: boolean) => publish('mochi:notify', { summary, sticky })
  const box = () => screen.getByRole('button', { name: 'Dismiss message' })

  it('goes after six seconds, and with a click', async () => {
    await mount()
    await notify('Build finished')
    expect(box()).toHaveTextContent('Build finished')
    expect(regions()).toHaveLength(2)
    await tick(5900)
    expect(box()).toBeInTheDocument()
    await tick(500)
    expect(screen.queryByText('Build finished')).toBeNull()
    expect(regions()).toHaveLength(1)

    await notify('Again')
    fireEvent.click(box())
    expect(bridge.broadcast).toHaveBeenLastCalledWith({ petBubbleRead: true })
    await tick(300)
    expect(screen.queryByText('Again')).toBeNull()
  })

  it('stays when it is sticky, until it is read on any display', async () => {
    await mount()
    await notify('Look at this', true)
    await tick(60_000)
    expect(box()).toBeInTheDocument()
    await bridge.hear('pet', { petBubbleRead: true })
    await tick(300)
    expect(screen.queryByText('Look at this')).toBeNull()
  })

  it('is replaced by the next, with its own time, and never empty', async () => {
    await mount()
    await notify('One')
    await tick(5000)
    await notify('Two')
    await tick(5000)
    expect(box()).toHaveTextContent('Two')
    await notify('')
    await notify(7)
    expect(box()).toHaveTextContent('Two')
  })

  it('stands above the pet, or below it at the top', async () => {
    const view = await mount({ x: 300, y: 400 })
    await notify('Hi')
    expect(parseFloat(box().style.top)).toBeLessThan(400)
    view.unmount()
    await mount({ x: 300, y: 10 })
    await notify('Hi')
    expect(parseFloat(box().style.top)).toBe(10 + SIZE + 6)
  })
})

describe('a walk', () => {
  it('ends where Mochi sent it, is saved, and is counted once', async () => {
    await mount()
    await move({ x: 500, y: 400 })
    await tick(300)
    expect(screen.getByTitle('Mochi: walking')).toBeInTheDocument()
    expect(spot()[0]).toBeGreaterThan(300)
    await tick(1500)
    expect(spot()).toEqual([500, 400])
    expect(saved()).toEqual({ x: 500, y: 400 })
    expect(sent('/walk-done')).toHaveLength(1)
    const [{ pixels }] = sent('/walk-distance') as { pixels: number }[]
    expect(pixels).toBeCloseTo(200, 3)
    expect(screen.getByTitle('Mochi: idle')).toBeInTheDocument()
  })

  it('leans on a diagonal and faces where it goes', async () => {
    await mount({ x: 500, y: 300 })
    await move({ x: 400, y: 400 })
    await tick(100)
    expect(pet().style.transform).toMatch(/^scaleX\(-1\) rotate\([\d.]+deg\)$/)
  })

  it('goes through its points, and takes more on the way', async () => {
    await mount()
    await move({ waypoints: [{ x: 400, y: 400 }, { x: 402, y: 400 }] })
    await tick(200)
    await move({ waypoints: [{ x: 400, y: 300 }], interrupt: false })
    await tick(3000)
    expect(spot()).toEqual([400, 300])
    expect(sent('/walk-done')).toHaveLength(1)
  })

  it('gives way to a new one', async () => {
    await mount()
    await move({ x: 800, y: 400 })
    await tick(500)
    await move({ behavior: 'hide_left' })
    await tick(6000)
    expect(spot()).toEqual([0, 400])
    expect(art()).toBe(toDataUri(peekSvg))
    expect(sent('/peeking')).toEqual([{ peeking: false }, { peeking: true }])
  })

  it('stops where the pet is grabbed', async () => {
    await mount()
    await move({ x: 800, y: 400 })
    await tick(300)
    const [x] = spot()
    fireEvent.mouseDown(pet(), { clientX: x + 5, clientY: 410 })
    fireEvent.mouseUp(window)
    await tick(3000)
    expect(spot()[0]).toBe(x)
    expect(sent('/walk-done')).toEqual([])
    expect(sent('/walk-distance')).toHaveLength(1)
  })
})

describe('a drag', () => {
  const grab = (dx = 50, dy = 0) => fireEvent.mouseDown(pet(), { clientX: spot()[0] + dx, clientY: spot()[1] + dy })
  const to = (clientX: number, clientY: number) => fireEvent.mouseMove(window, { clientX, clientY })

  it('follows the mouse and leaves the pet where it is let go', async () => {
    await mount()
    grab()
    expect(bridge.beginDrag).not.toHaveBeenCalled()
    to(500, 420)
    to(510, 420)
    expect(bridge.beginDrag).toHaveBeenCalledExactlyOnceWith({ offsetX: 50, offsetY: 0, width: SIZE, height: SIZE })
    expect(spot()).toEqual([460, 420])
    fireEvent.mouseUp(window)
    expect(bridge.endDrag).toHaveBeenCalledTimes(1)
    await bridge.drag('end', 461, 421)
    expect(saved()).toEqual({ x: 461, y: 421 })
    expect(sent('/stat')).toEqual([{ kind: 'drag' }])
    to(700, 700)
    expect(spot()).toEqual([461, 421])
  })

  it('ends at the side when it is let go near one', async () => {
    await mount()
    grab()
    to(80, 420)
    fireEvent.mouseUp(window)
    expect(spot()).toEqual([0, 420])
    expect(sent('/peeking')).toEqual([{ peeking: false }, { peeking: true }])
    // Taken out again, it stops peeking as soon as it moves.
    grab()
    to(400, 420)
    expect(sent('/peeking')).toEqual([{ peeking: false }, { peeking: true }, { peeking: false }])
  })

  it('moves the pet to another display with the desktop app', async () => {
    await mount()
    grab()
    to(500, 420)
    await bridge.activate({ active: false })
    expect(screen.queryByRole('button')).toBeNull()
    to(520, 420)
    await bridge.activate({ active: true, x: 10, y: 20, dragging: true })
    await bridge.drag('move', 200, 210)
    // This copy's own mouse does not hold it.
    to(900, 700)
    expect(spot()).toEqual([200, 210])
    await bridge.drag('end', 205, 215)
    expect(saved()).toEqual({ x: 205, y: 215 })
    await bridge.drag('move', 1, 1)
    expect(spot()).toEqual([205, 215])
  })

  it('is let go from any copy, once', async () => {
    render(<PetWindow />)
    await tick(50)
    await bridge.drag('start')
    await bridge.drag('move', 1, 1)
    fireEvent.mouseUp(window)
    fireEvent.mouseUp(window)
    expect(bridge.endDrag).toHaveBeenCalledTimes(1)
  })

  it('ends by itself when the release was lost', async () => {
    await mount()
    grab()
    to(500, 420)
    await tick(2000)
    expect(bridge.endDrag).toHaveBeenCalledTimes(1)
    to(600, 420)
    expect(spot()).toEqual([450, 420])
  })
})

describe('its menu', () => {
  const open = async (x = 40, y = 60) => {
    fireEvent.contextMenu(pet(), { clientX: x, clientY: y })
    await tick()
  }
  const pick = (name: string | RegExp) => fireEvent.click(screen.getByRole('menuitem', { name }))

  it('has its rows in order, with the keys that bring a hidden pet back', async () => {
    await mount()
    await open()
    expect(screen.getAllByRole('menuitem').map((r) => r.textContent)).toEqual([
      'Appearance Gallery', 'Settings', 'Kiro Crew Dashboard', 'Quiet for 1 hour', 'HideAlt+Shift+H',
    ])
    expect(regions()).toEqual([{ x: 0, y: 0, width: window.innerWidth, height: window.innerHeight }])
  })

  it('names no keys that do not work', async () => {
    bridge.shortcuts.mockResolvedValue([shortcut('hide-all', 'Alt+Shift+H', false)])
    await mount()
    await open()
    expect(screen.getByRole('menuitem', { name: 'Hide' })).toBeInTheDocument()
  })

  it.each([['Appearance Gallery', 'avatar'], ['Settings', 'settings']])('%s opens its window', async (row, id) => {
    await mount()
    await open()
    pick(row)
    expect(bridge.open).toHaveBeenCalledExactlyOnceWith(id)
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('opens the dashboard on its chat', async () => {
    await mount()
    await open()
    pick('Kiro Crew Dashboard')
    expect(bridge.showSession).toHaveBeenCalledExactlyOnceWith('mochi')
  })

  it('starts quiet mode, and ends it with the time it would', async () => {
    await mount()
    await open()
    pick('Quiet for 1 hour')
    await tick()
    expect(sent('/quiet')).toEqual([{ minutes: 60 }])
    const until = Date.now() + 1_800_000
    answers['GET /pet-state'] = { state: 'idle', mood: 'neutral', silentUntil: until }
    await open()
    const time = new Intl.DateTimeFormat('en', { hour: '2-digit', minute: '2-digit' }).format(until)
    pick(`Resume notifications (quiet until ${time})`)
    await tick()
    expect(sent('/quiet')).toEqual([{ minutes: 60 }, { minutes: 0 }])
    expect(screen.queryByRole('button', { name: 'Dismiss message' })).toBeNull()
  })

  it('says when quiet mode could not be set', async () => {
    answers['POST /quiet'] = refusal(403, { code: 'owner_only' })
    await mount()
    await open()
    pick('Quiet for 1 hour')
    await tick()
    expect(screen.getByRole('button', { name: 'Dismiss message' })).toHaveTextContent('Save failed')
  })

  it.each([
    ['a click elsewhere', () => fireEvent.mouseDown(document.body)], ['Escape', () => fireEvent.keyDown(document.activeElement!, { key: 'Escape' })],
    ['leaving the window', () => fireEvent.blur(window)],
  ])('closes with %s', async (_how, close) => {
    await mount()
    await open()
    close()
    expect(screen.queryByRole('menu')).toBeNull()
    expect(regions()).toEqual([{ x: 300, y: 400, width: SIZE, height: SIZE }])
  })
})

describe('opening the chat', () => {
  it.each([
    ['a double click', () => fireEvent.doubleClick(pet())], ['Enter', () => fireEvent.keyDown(pet(), { key: 'Enter' })],
    ['Space', () => fireEvent.keyDown(pet(), { key: ' ' })],
  ])('takes %s', async (_how, act_) => {
    await mount()
    act_()
    fireEvent.keyDown(pet(), { key: 'x' })
    expect(bridge.open).toHaveBeenCalledExactlyOnceWith('panel')
    expect(bridge.close).not.toHaveBeenCalled()

    await bridge.windowChange('panel', true)
    act_()
    expect(bridge.open).toHaveBeenCalledTimes(1)
    expect(bridge.close).toHaveBeenCalledExactlyOnceWith('panel')
  })
})

describe('a message for the chat', () => {
  it('is said short, and a press opens the chat with the whole text', async () => {
    await mount()
    await publish('mochi:notify', { summary: 'Your briefing is ready', pushToChat: true })
    fireEvent.click(screen.getByRole('button', { name: 'Your briefing is ready' }))
    expect(bridge.open).toHaveBeenCalledExactlyOnceWith('panel')
    expect(bridge.broadcast).toHaveBeenLastCalledWith({ petBubbleRead: true })
    await publish('mochi:notify', { summary: 'Only a word' })
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss message' }))
    expect(bridge.open).toHaveBeenCalledTimes(1)
  })
})

describe('what the chat does', () => {
  const approval = () => screen.queryByRole('button', { name: 'Mochi needs your approval to continue' })
  const answer = () => screen.queryByRole('button', { name: 'Mochi needs your answer to continue' })
  const doing = () => pet().querySelector('img')?.title.split(': ')[1]
  const messages = () => bridge.broadcast.mock.calls.map(([m]) => m)

  it('shows on the pet: at work, then as the backend says', async () => {
    await mount()
    await chat('running')
    await tick(200)
    expect(doing()).toBe('working')
    // The backend's own word of the same turn.
    await says('thinking')
    await tick(3000)
    expect(doing()).toBe('working')
    await chat('idle')
    await tick(200)
    expect(doing()).toBe('idle')
    await says('idle')
    await says('thinking')
    await tick(3000)
    expect(doing()).toBe('thinking')
  })

  it('does not stop a walk', async () => {
    await mount()
    await chat('running')
    await tick(3000)
    await move({ x: 900, y: 400 })
    await tick(100)
    expect(doing()).toBe('walking')
    await tick(20_000)
    expect(doing()).toBe('working')
  })

  it('ends a lasting mood, and wakes the pet for good', async () => {
    answers['GET /pet-state'] = { state: 'offline', mood: 'sleepy', silentUntil: 0 }
    await mount()
    await tick(3000)
    const asleep = art()
    await chat('running')
    await tick(3000)
    expect(doing()).toBe('working')
    expect(art()).not.toBe(asleep)
    await chat('idle')
    // Also when the backend is read again and still says the same.
    await tick(70_000)
    expect(doing()).toBe('idle')
  })

  it('shows a failure for three seconds, once', async () => {
    await mount()
    await chat('running')
    await tick(2500)
    await chat('failed')
    await tick(200)
    expect(doing()).toBe('error')
    await tick(3000)
    await tick(200)
    expect(doing()).toBe('idle')
  })

  it('leaves out a failure from before it opened', async () => {
    stubChatActivity('failed')
    await mount()
    await tick(200)
    expect(doing()).toBe('idle')
  })

  it('says that a tool waits until the wait ends, over other bubbles', async () => {
    await mount()
    await chat('approval')
    expect(approval()).toBeInTheDocument()
    await publish('mochi:notify', { summary: 'Price fell' })
    expect(screen.getByText('Price fell')).toBeInTheDocument()
    await tick(60_000)
    expect(screen.queryByText('Price fell')).toBeNull()
    expect(approval()).toBeInTheDocument()
    await chat('running')
    expect(approval()).toBeNull()
    await chat('question')
    expect(answer()).toBeInTheDocument()
    await tick(3000)
    expect(doing()).toBe('idle')
  })

  it('opens the chat from the bubble, and says the next wait again', async () => {
    await mount()
    await bridge.windowChange('panel', true)
    await chat('approval')
    fireEvent.click(approval()!)
    expect(bridge.open).toHaveBeenCalledExactlyOnceWith('panel')
    expect(bridge.close).not.toHaveBeenCalled()
    expect(messages()).toContainEqual({ petWaitRead: 'approval' })
    expect(approval()).toBeNull()
    await chat('running')
    await chat('approval')
    expect(approval()).toBeInTheDocument()
  })

  it('is put away on every display, also on one plugged in later', async () => {
    await mount()
    await chat('approval')
    await bridge.hear('pet', { petWaitRead: 'approval' })
    expect(approval()).toBeNull()
    bridge.broadcast.mockClear()
    await bridge.hear('pet', { petAsksHidden: true })
    expect(messages()).toEqual([{ petWaitRead: 'approval' }])
  })

  it('is not said again by a copy that was told before it knew of the wait', async () => {
    await mount()
    await bridge.hear('pet', { petWaitRead: 'question' })
    await chat('question')
    expect(answer()).toBeNull()
  })
})

describe('the turns of the chat, for the backend', () => {
  const events = () => sent('/pet-event').map((body) => (body as { event: string }).event)
  const told = () => bridge.broadcast.mock.calls.map(([m]) => m as { petTurnOpen?: boolean }).filter((m) => 'petTurnOpen' in m)
  beforeEach(() => { answers['POST /pet-event'] = {} })

  it('are told when they start and when they end, never twice', async () => {
    await mount()
    expect(events()).toEqual([])
    await chat('running')
    await tick(120_000)
    expect(events()).toEqual(['user_input'])
    await chat('approval')
    await chat('running')
    expect(events()).toEqual(['user_input', 'tool_call'])
    await chat('idle')
    await tick(120_000)
    expect(events()).toEqual(['user_input', 'tool_call', 'task_complete'])
    await chat('running')
    await chat('failed')
    await tick(5000)
    expect(events().slice(3)).toEqual(['user_input', 'error'])
  })

  it('are told by the copy that has the pet alone', async () => {
    await mount()
    await bridge.activate({ active: false })
    await chat('running')
    await chat('idle')
    await chat('running')
    expect(events()).toEqual([])
  })

  it('are told while the pet is hidden', async () => {
    await mount()
    await bridge.press('hide-all')
    await chat('running')
    await chat('idle')
    expect(events()).toEqual(['user_input', 'task_complete'])
  })

  it('are said once more by a copy that gets the pet in the middle of one', async () => {
    await mount()
    await bridge.activate({ active: false })
    await chat('running')
    await bridge.hear('pet', { petTurnOpen: true })
    await bridge.activate({ active: true })
    await tick(120_000)
    expect(events()).toEqual(['user_input'])
    expect(told()).toEqual([{ petTurnOpen: true }])
    await chat('idle')
    expect(events()).toEqual(['user_input', 'task_complete'])
  })

  it('end also when the copy that told the start is gone', async () => {
    await mount()
    await bridge.activate({ active: false })
    await chat('running')
    await bridge.hear('pet', { petTurnOpen: true })
    await chat('idle')
    expect(events()).toEqual([])
    await bridge.activate({ active: true })
    expect(events()).toEqual(['task_complete'])
  })

  it('are not ended again by a copy that gets the pet later', async () => {
    await mount()
    await bridge.activate({ active: false })
    await chat('running')
    await bridge.hear('pet', { petTurnOpen: true })
    await chat('idle')
    await bridge.hear('pet', { petTurnOpen: false })
    await bridge.activate({ active: true })
    expect(events()).toEqual([])
  })

  it('reach the backend in order, also when one is slow or lost', async () => {
    let answer = (_: unknown) => {}
    answers['POST /pet-event'] = () => new Promise((r) => { answer = r })
    await mount()
    await chat('running')
    await chat('idle')
    expect(events()).toEqual(['user_input'])
    answers['POST /pet-event'] = {}
    await act(async () => answer(new Response('', { status: 503 })))
    await tick()
    expect(events()).toEqual(['user_input', 'task_complete'])
  })
})

describe('the shortcut of the chat', () => {
  it('opens it, and closes it when it is open', async () => {
    await mount()
    await bridge.press('toggle-window')
    expect(bridge.open).toHaveBeenCalledExactlyOnceWith('panel')
    await bridge.windowChange('panel', true)
    await bridge.press('toggle-window')
    expect(bridge.close).toHaveBeenCalledExactlyOnceWith('panel')
  })
})

describe('hiding', () => {
  it('takes the pet and its chat away, and the shortcut brings both back', async () => {
    await mount()
    await bridge.windowChange('panel', true)
    fireEvent.contextMenu(pet(), { clientX: 40, clientY: 60 })
    fireEvent.click(screen.getByRole('menuitem', { name: /^Hide/ }))
    await bridge.windowChange('panel', false)
    expect(screen.queryByRole('button')).toBeNull()
    expect(bridge.close).toHaveBeenCalledExactlyOnceWith('panel')
    expect(bridge.broadcast).toHaveBeenLastCalledWith({ petHidden: true, reopenPanel: true })
    expect(regions()).toEqual([])
    expect(sent('/presence').at(-1)).toEqual({ visible: false })

    await move({ x: 700, y: 100 })
    await bridge.press('other')
    expect(screen.queryByRole('button')).toBeNull()
    await bridge.press('hide-all')
    expect(spot()).toEqual([300, 400])
    expect(bridge.open).toHaveBeenCalledExactlyOnceWith('panel')
    expect(sent('/presence').at(-1)).toEqual({ visible: true })
  })

  it('is told to a copy that opens later, which asks for it once', async () => {
    await mount()
    const asked = () => bridge.broadcast.mock.calls.filter(([m]) => (m as { petAsksHidden?: boolean }).petAsksHidden)
    expect(asked()).toEqual([[{ petAsksHidden: true }]])
    await bridge.activate({ active: true })
    expect(asked()).toHaveLength(1)
    // Shown, it has nothing to answer.
    bridge.broadcast.mockClear()
    await bridge.hear('pet', { petAsksHidden: true })
    expect(bridge.broadcast).not.toHaveBeenCalled()
    await bridge.press('hide-all')
    bridge.broadcast.mockClear()
    await bridge.hear('pet', { petAsksHidden: true })
    expect(bridge.broadcast).toHaveBeenCalledExactlyOnceWith({ petHidden: true, reopenPanel: false })
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('holds for the copy the pet comes to, and leaves a closed chat closed', async () => {
    render(<PetWindow />)
    await tick(50)
    await bridge.hear('pet', { petHidden: true, reopenPanel: false })
    await bridge.activate({ active: true })
    expect(screen.queryByRole('button')).toBeNull()
    await bridge.press('hide-all')
    expect(pet()).toBeInTheDocument()
    expect(bridge.open).not.toHaveBeenCalled()
  })
})

describe('the word that it is there', () => {
  it('is sent at once, every 30 seconds, and when the window is hidden', async () => {
    await mount()
    expect(sent('/presence')).toEqual([{ visible: true }])
    await tick(30_000)
    expect(sent('/presence')).toHaveLength(2)
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })
    fireEvent(document, new Event('visibilitychange'))
    Reflect.deleteProperty(document, 'visibilityState')
    expect(sent('/presence').at(-1)).toEqual({ visible: false })
    await bridge.activate({ active: false })
    await tick(60_000)
    expect(sent('/presence')).toHaveLength(3)
  })
})

it('comes back ten seconds after it could not be drawn', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  await mount()
  const resolve = vi.spyOn(AnimationResolver.prototype, 'resolve')
    .mockImplementation(() => { throw new Error('art') })
  await publish('mochi:mood', { args: ['happy'] })
  expect(screen.queryByRole('button')).toBeNull()
  resolve.mockRestore()
  await tick(10_000)
  expect(spot()).toEqual([300, 400])
})
