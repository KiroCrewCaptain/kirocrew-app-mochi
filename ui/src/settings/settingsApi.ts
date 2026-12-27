/**
 * What the Settings window asks for beside the app's plain routes: a save of only
 * what changed, a tool discovery, and the desktop app's shortcuts and Crews.
 */
import { updateSettings, type MochiSettings } from '../api'
import { announceChange, desktopBridge } from '../desktop/bridge'
import type { DesktopGateways, DesktopShortcut } from '../desktop/types'
import { appFetch } from '../host/appFetch'

/** The settings this window has a control for. It never writes another one. */
const EDITED = [
  'petName', 'language', 'mode', 'silentSubagents', 'chatAlwaysOnTop', 'activityTier', 'bgModel', 'extraMcpServers',
] as const satisfies readonly (keyof MochiSettings)[]

/** The edited settings that differ, so a save leaves what another window changed. */
export function changedSettings(from: MochiSettings, to: MochiSettings): Partial<MochiSettings> {
  return Object.fromEntries(
    EDITED.filter((key) => JSON.stringify(from[key]) !== JSON.stringify(to[key])).map((key) => [key, to[key]]),
  )
}

export async function saveSettings(patch: Partial<MochiSettings>): Promise<void> {
  await updateSettings(patch)
  announceChange('settings')
}

export interface McpTools {
  tools: { name: string }[]
  fromCache: boolean
  /** One of the codes `McpSection` has a text for; any other reads as its general one. */
  errorCode?: string
  status?: 'needs_auth'
}

/** Start one MCP server and list its tools. A failure is a code, never the server's text. */
export async function discoverMcpTools(name: string): Promise<McpTools> {
  try {
    const res = await appFetch(`/api/apps/mochi/mcp-tools/${encodeURIComponent(name)}`, { method: 'POST' })
    const body = (await res.json().catch(() => ({}))) as {
      tools?: { name: string }[]
      cached?: boolean
      code?: string
      status?: string
    }
    if (!res.ok) return { tools: [], fromCache: false, errorCode: body.code || 'http_error' }
    const tools = body.tools ?? []
    const fromCache = body.cached === true
    if (body.status === 'needs_auth') return { tools, fromCache, status: 'needs_auth' }
    // A server that did not answer is a 200 with no tools, not one that has none.
    if (body.status && body.status !== 'ok') return { tools, fromCache: false, errorCode: 'probe_failed' }
    return { tools, fromCache }
  } catch {
    return { tools: [], fromCache: false, errorCode: 'network' }
  }
}

/** Mochi's shortcuts on this computer; `null` when this desktop app cannot say. */
export async function listShortcuts(): Promise<DesktopShortcut[] | null> {
  return (await desktopBridge()?.shortcuts?.()) ?? null
}

/** Bind a shortcut to the keys just pressed. */
export async function bindShortcut(id: string, accelerator: string): Promise<{
  result: 'ok' | 'taken' | 'invalid'
  shortcuts?: DesktopShortcut[]
}> {
  const answer = await desktopBridge()?.setShortcut?.(id, accelerator)
  if (answer?.ok) return { result: 'ok', shortcuts: answer.shortcuts }
  const taken = answer?.reason === 'in-use' || answer?.reason === 'unavailable'
  return { result: taken ? 'taken' : 'invalid', shortcuts: answer?.shortcuts }
}

/** Whether this desktop app lets the person choose a Crew at all. */
export function canChooseCrew(): boolean {
  const bridge = desktopBridge()
  return bridge?.listGateways !== undefined && bridge.chooseGateway !== undefined
}

/** The person's Crews; `null` when they could not be read. */
export async function listCrews(): Promise<DesktopGateways | null> {
  return (await desktopBridge()?.listGateways?.()) ?? null
}

/**
 * Show the Mochi of Crew *id*. `waiting`: the choice is kept, and that Crew has not
 * answered yet. `failed`: nothing was kept. When the windows move, the desktop app
 * closes this one, so the call may never answer.
 */
export async function chooseCrew(id: string): Promise<'moved' | 'waiting' | 'failed'> {
  const answer = await desktopBridge()?.chooseGateway?.(id)
  if (answer?.ok) return 'moved'
  return answer?.chosen === id ? 'waiting' : 'failed'
}
