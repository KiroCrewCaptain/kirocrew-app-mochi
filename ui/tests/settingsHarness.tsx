/** The gateway and the desktop app as the Settings window and the pet meet them. */
import { act, fireEvent, screen } from '@testing-library/react'
import { vi } from 'vitest'
import type { DesktopGateways, DesktopShortcut } from '../src/desktop/types'

export const STORED = {
  petName: 'Mochi', language: '', mode: 'normal', activityTier: 'balanced', bgModel: '',
  silentSubagents: false, chatAlwaysOnTop: true, extraMcpServers: [] as unknown[],
  // What other windows own.
  activeAppearance: 'mine', colorMaps: { mine: {} }, customPresets: [{ id: 'p' }], catPreset: null,
  shortcuts: { toggleWindow: 'Alt+M' }, petInstance: 'self', soul: 'kind',
}

export const STATS = {
  firstLaunch: '2026-01-01T00:00:00.000Z', streak: 4, lastActiveDate: '2026-08-10', companionSeconds: 7260,
  messages: { sent: 12, received: 9 }, walkSteps: 340, screenshots: 6, peeks: 3, drags: 2, thinkingSeconds: 95,
  latestActiveTime: '23:40', earliestActiveTime: '07:05', moods: { happy: 6, curious: 3, weird: 1 } as Record<string, number>,
  longestChat: 18, busiestDay: { date: '2026-08-09', messages: 22 }, lastMemoryHour: 3,
}

export const NO_STATS = {
  ...STATS, companionSeconds: 0, streak: 0, messages: { sent: 0, received: 0 }, walkSteps: 0, screenshots: 0,
  peeks: 0, drags: 0, thinkingSeconds: 0, latestActiveTime: '', earliestActiveTime: '', moods: {},
  longestChat: 0, busiestDay: { date: '', messages: 0 },
}

type Answer = unknown | Response | Error | Promise<unknown>

/** What each route answers: a body, a whole `Response`, or an `Error` for no network. */
export const answers: Record<string, Answer | (() => Answer)> = {}
export const saves: Record<string, unknown>[] = []
export const probes: string[] = []
/** Every write, as `/path` and its body. */
export const posts: [string, unknown][] = []

/** The calls that change something, in the order they were made. */
export const order: string[] = []

const API = '/api/apps/mochi'

async function gateway(url: string, init?: RequestInit): Promise<Response> {
  if (!url.startsWith(`${API}/`)) throw new Error(`Mochi's page may not ask for ${url}`)
  const path = url.slice(API.length)
  const method = init?.method ?? 'GET'
  if (method === 'POST' && init?.body) posts.push([path, JSON.parse(String(init.body))])
  if (method === 'POST' && path === '/settings') {
    saves.push(JSON.parse(String(init?.body)))
    order.push('save')
  }
  if (path.startsWith('/mcp-tools/')) probes.push(path)
  const key = `${method} ${path}`
  const found = answers[key]
  const answer = await (typeof found === 'function' ? (found as () => Answer)() : found)
  if (answer instanceof Error) throw answer
  if (answer instanceof Response) return answer
  return answer === undefined ? new Response('{}', { status: 500 }) : new Response(JSON.stringify(answer))
}

export const refusal = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })

export function shortcut(id: string, accelerator: string, registered = true): DesktopShortcut {
  return { id, window: 'panel', defaultAccelerator: accelerator, accelerator, custom: false, registered }
}

export const crew = (id: string, name: string, over: Partial<DesktopGateways['gateways'][number]> = {}) => (
  { id, name, state: 'connected', connected: true, appEnabled: true, ...over }
)

export function crews(over: Partial<DesktopGateways> = {}): DesktopGateways {
  return { state: 'ready', gateways: [crew('remote-1', 'Remote crew')], chosen: 'self', showing: 'self', ...over }
}

export function installDesktop() {
  let shortcuts = [
    shortcut('toggle-window', 'Alt+Shift+M'), shortcut('hide-all', 'Alt+Shift+H'), shortcut('screen-capture', 'Alt+Shift+X'),
  ]
  const bridge = {
    level: 3, app: 'mochi', window: 'settings', kind: 'panel',
    ready: vi.fn(), close: vi.fn(), open: vi.fn(), setHitRegions: vi.fn(), setFocusable: vi.fn(),
    onShortcut: () => () => {},
    onMessage: () => () => {},
    broadcast: vi.fn(),
    openExternal: vi.fn(),
    listGateways: vi.fn<() => Promise<DesktopGateways | null>>(async () => crews()),
    chooseGateway: vi.fn(async (id: string) => {
      order.push('crew')
      return { ok: true, chosen: id, showing: id } as { ok: boolean; chosen?: string; showing?: string }
    }),
    shortcuts: vi.fn<() => Promise<DesktopShortcut[] | null>>(async () => shortcuts),
    setShortcut: vi.fn(async (id: string, accelerator: string | null) => {
      shortcuts = shortcuts.map((s) => (s.id === id ? { ...s, accelerator: accelerator ?? '', custom: true } : s))
      return { ok: true, shortcuts } as { ok: boolean; reason?: string; shortcuts?: DesktopShortcut[] }
    }),
  }
  ;(window as unknown as { kirocrewDesktopWindow?: unknown }).kirocrewDesktopWindow = bridge
  return bridge
}

/** A fresh gateway and desktop app. Call from `beforeEach`. */
export function installHost() {
  for (const key of Object.keys(answers)) delete answers[key]
  saves.length = 0
  probes.length = 0
  posts.length = 0
  order.length = 0
  Object.assign(answers, {
    'GET /settings': STORED, 'POST /settings': {}, 'GET /stats': STATS, 'GET /models': [], 'GET /mcp-servers': { servers: [] },
  })
  vi.stubGlobal('fetch', vi.fn(gateway))
  return installDesktop()
}

export function removeHost() {
  vi.unstubAllGlobals()
  delete (window as unknown as { kirocrewDesktopWindow?: unknown }).kirocrewDesktopWindow
}

/** Press a chord and let go of it. */
export async function press(...keys: (string | { key: string; code: string })[]) {
  await act(async () => {
    for (const key of keys) fireEvent.keyDown(window, typeof key === 'string' ? { key } : key)
    fireEvent.keyUp(window, typeof keys[0] === 'string' ? { key: keys[0] } : keys[0])
  })
}

export const openSection = (label: string) => fireEvent.click(screen.getByRole('button', { name: label }))

/** The footer's Save; the question about unsaved edits has a second one. */
export const saveButton = () => screen.getAllByRole('button', { name: 'Save' })[0] as HTMLButtonElement

export const rename = (name: string) => (
  fireEvent.change(screen.getByRole('textbox', { name: 'Pet Name' }), { target: { value: name } })
)
