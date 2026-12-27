/** Which of the person's MCP servers Mochi may use, and the tools each has. */
import { useEffect, useId, useRef, useState, type FC, type KeyboardEvent, type ReactNode } from 'react'
import { ErrorNotice } from '@kirocrew/app-sdk/ui'
import { ChevronDown, ChevronRight, Plus, X } from 'lucide-react'
import { getMcpServers, type McpServerEntry, type MochiSettings } from '../api'
import { i18nT } from '../host/i18n'
import { MiniToggle, Section } from './fields'
import { discoverMcpTools, type McpTools } from './settingsApi'

type Agent = McpServerEntry['agents'][number]

/** Mochi's own server and Kiro Crew's are always granted, so they cannot be removed. */
function isCore(name: string): boolean {
  return name.startsWith('mochi:') || name === 'kirocrew-cron' || name === 'kirocrew-core'
}

const NEW_ENTRY = { agents: ['chat'] as Agent[], autoApprove: [] as string[], disabledTools: [] as string[] }

/** A stored server: a bare name, or an object that may lack a list. */
const toEntry = (e: string | McpServerEntry): McpServerEntry => {
  if (typeof e === 'string') return { name: e, ...NEW_ENTRY }
  const { agents = NEW_ENTRY.agents, autoApprove = [], disabledTools = [] } = e as Partial<McpServerEntry>
  return { ...e, agents, autoApprove, disabledTools }
}

/** Where in the dashboard MCP servers are set up, in the dashboard's own words. */
const mcpServersPlace = () => ({ capabilities: i18nT('nav.agent_capabilities'), tab: i18nT('nav.mcp_servers') })

function errorText(code: string): string {
  switch (code) {
    case 'server_disabled': return i18nT('apps.mochi.settingsPanel.mcp_error_disabled', mcpServersPlace())
    case 'probe_in_progress': return i18nT('apps.mochi.settingsPanel.mcp_error_in_progress')
    case 'server_not_found': return i18nT('apps.mochi.settingsPanel.mcp_error_not_found')
    case 'probe_failed': return i18nT('apps.mochi.settingsPanel.mcp_error_probe_failed', mcpServersPlace())
    default: return i18nT('apps.mochi.settingsPanel.mcp_error_generic')
  }
}

function agentLabel(agents: Agent[]): string {
  if (!agents.includes('bg')) return i18nT('apps.mochi.settingsPanel.mcp_agent_chat_only')
  return agents.includes('chat')
    ? i18nT('apps.mochi.settingsPanel.mcp_agent_chat_bg')
    : i18nT('apps.mochi.settingsPanel.mcp_agent_bg_only')
}

const ToolGroup: FC<{ label: string; tools: string[]; color: string; stale?: boolean }> = ({ label, tools, color, stale = false }) => (
  tools.length === 0 ? null : (
    <div>
      <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 2 }}>
        {label} <span style={{ opacity: 0.6 }}>({tools.length})</span>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3 }}>
        {tools.map((t) => (
          <span key={t} style={{
            fontSize: 10, padding: '1px 6px', borderRadius: 3,
            background: stale ? 'var(--bg)' : 'var(--bg-input)',
            border: `1px solid ${stale ? 'var(--border)' : color}`,
            color, opacity: stale ? 0.5 : 1,
            textDecoration: stale ? 'line-through' : 'none',
          }}>{t}</span>
        ))}
      </div>
    </div>
  )
)

/** The chat and background tabs of one server, over the panel of the selected one. */
const AgentTabs: FC<{ name: string; children: ReactNode }> = ({ name, children }) => {
  const [selected, setSelected] = useState<Agent>('chat')
  const id = useId()
  const refs = useRef<Partial<Record<Agent, HTMLButtonElement | null>>>({})
  const onKeyDown = (e: KeyboardEvent) => {
    const next = e.key === 'Home' ? 'chat' : e.key === 'End' ? 'bg'
      : e.key === 'ArrowLeft' || e.key === 'ArrowRight' ? (selected === 'chat' ? 'bg' : 'chat') : null
    if (!next) return
    e.preventDefault()
    setSelected(next)
    refs.current[next]?.focus()
  }
  return (
    <>
      <div role="tablist" aria-label={name} onKeyDown={onKeyDown}
        className="isolate flex w-fit max-w-full items-center rounded-lg border border-border bg-bg-elevated p-0.5"
        style={{ marginBottom: 6 }}>
        {(['chat', 'bg'] as const).map((tab) => {
          const on = selected === tab
          return (
            <button key={tab} type="button" role="tab" id={`${id}-${tab}`} ref={(el) => { refs.current[tab] = el }}
              aria-selected={on} aria-controls={on ? `${id}-panel` : undefined} tabIndex={on ? 0 : -1}
              onClick={() => setSelected(tab)}
              className="focus-ring whitespace-nowrap"
              style={{
                fontSize: 10, padding: '3px 10px', cursor: 'pointer', border: '1px solid var(--border)',
                background: on ? 'var(--accent-glow)' : 'var(--bg)',
                color: on ? 'var(--accent)' : 'var(--text-muted)',
                fontWeight: on ? 600 : 400,
                borderRadius: tab === 'chat' ? '4px 0 0 4px' : '0 4px 4px 0',
                borderLeft: tab === 'bg' ? 'none' : undefined,
              }}>{tab === 'chat' ? i18nT('apps.mochi.settingsPanel.mcp_tab_chat') : i18nT('apps.mochi.settingsPanel.mcp_tab_bg')}</button>
          )
        })}
      </div>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${selected}`}>{children}</div>
    </>
  )
}

/** One granted server, opened: who may use it, and its tools. */
const ServerDetail: FC<{
  entry: McpServerEntry
  core: boolean
  tools: McpTools | undefined
  refreshing: boolean
  onRefresh: () => void
  onAgents: (agents: Agent[]) => void
}> = ({ entry, core, tools, refreshing, onRefresh, onAgents }) => {
  const names = tools?.tools.map((t) => t.name) ?? []
  const listed = [...entry.autoApprove, ...entry.disabledTools]
  const setAgent = (agent: Agent, on: boolean) => (
    onAgents(on ? [...entry.agents, agent] : entry.agents.filter((a) => a !== agent))
  )
  const needsAuth = tools?.status === 'needs_auth'
  return (
    <div style={{ padding: '6px 0 2px 0' }}>
      {!core && (
        <div style={{ display: 'flex', gap: 16, marginBottom: 8 }}>
          <MiniToggle on={entry.agents.includes('chat')} onChange={(on) => setAgent('chat', on)}
            label={i18nT('apps.mochi.settingsPanel.mcp_agent_chat')} />
          <MiniToggle on={entry.agents.includes('bg')} onChange={(on) => setAgent('bg', on)}
            label={i18nT('apps.mochi.settingsPanel.mcp_agent_bg')} />
        </div>
      )}
      <AgentTabs name={entry.name}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
          {/* Not `disabled` while it runs: that would take the keyboard focus away. */}
          <button onClick={() => { if (!refreshing) onRefresh() }}
            aria-disabled={refreshing || undefined} aria-busy={refreshing || undefined}
            style={{
              fontSize: 10, padding: '3px 8px', borderRadius: 4, cursor: refreshing ? 'default' : 'pointer',
              background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)',
              opacity: refreshing ? 0.5 : 1,
            }}>{refreshing ? i18nT('apps.mochi.settingsPanel.mcp_refreshing') : i18nT('apps.mochi.settingsPanel.mcp_refresh_tools')}</button>
          {tools?.fromCache && <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{i18nT('apps.mochi.settingsPanel.mcp_from_cache')}</span>}
          <span role="status" aria-live="polite" style={{ fontSize: 11, color: 'var(--text-muted)' }}
            title={needsAuth ? i18nT('pages.connectionsPage.not_verified_help', { provider: entry.name }) : undefined}>
            {needsAuth ? i18nT('pages.overview.mcpTab.not_verified') : ''}
          </span>
          {!needsAuth && tools?.errorCode && (
            <span style={{ display: 'inline-flex', alignItems: 'center', color: 'var(--danger)', fontSize: 11 }}>
              <ErrorNotice variant="inline" message={errorText(tools.errorCode)} />
            </span>
          )}
        </div>
        {!tools && <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 4 }}>{i18nT('apps.mochi.settingsPanel.mcp_no_tools')}</div>}
        {tools && (
          <div style={{ marginTop: 2, display: 'flex', flexDirection: 'column', gap: 4 }}>
            <ToolGroup label={i18nT('apps.mochi.settingsPanel.mcp_auto_approved')} color="#22c55e"
              tools={names.filter((t) => entry.autoApprove.includes(t))} />
            <ToolGroup label={i18nT('apps.mochi.settingsPanel.mcp_disabled')} color="var(--danger)"
              tools={names.filter((t) => entry.disabledTools.includes(t))} />
            <ToolGroup label={i18nT('apps.mochi.settingsPanel.mcp_needs_approval')} color="var(--text-muted)"
              tools={names.filter((t) => !listed.includes(t))} />
            <ToolGroup label={i18nT('apps.mochi.settingsPanel.mcp_stale')} color="var(--text-muted)" stale
              tools={names.length > 0 ? listed.filter((t) => !names.includes(t)) : []} />
          </div>
        )}
      </AgentTabs>
    </div>
  )
}

export const McpSection: FC<{
  config: Pick<MochiSettings, 'petName' | 'extraMcpServers'>
  edit: (patch: Partial<MochiSettings>) => void
}> = ({ config, edit }) => {
  const [servers, setServers] = useState<string[] | 'failed' | null>(null)
  const [expanded, setExpanded] = useState<string | null>(null)
  const [tools, setTools] = useState<Record<string, McpTools | undefined>>({})
  const [refreshing, setRefreshing] = useState<string | null>(null)
  /** What a removed server was set to, for when it is added again. */
  const removed = useRef<Record<string, McpServerEntry>>({})

  useEffect(() => {
    let alive = true
    getMcpServers().then(
      (body) => { if (alive) setServers(body.servers.map((s) => s.name)) },
      () => { if (alive) setServers('failed') },
    )
    return () => { alive = false }
  }, [])

  if (servers === null || servers === 'failed' || servers.length === 0) {
    return (
      <Section title={i18nT('apps.mochi.settingsPanel.mcp_title')}>
        <div role={servers === 'failed' ? 'alert' : undefined}
          style={{ fontSize: 10, color: servers === 'failed' ? 'var(--danger)' : 'var(--text-muted)' }}>
          {servers === null
            ? i18nT('apps.mochi.settingsPanel.mcp_loading')
            : servers === 'failed'
              ? i18nT('apps.mochi.error.panel_title')
              : i18nT('apps.mochi.settingsPanel.mcp_empty', mcpServersPlace())}
        </div>
      </Section>
    )
  }

  const granted = config.extraMcpServers
  const entryOf = (name: string): McpServerEntry | undefined =>
    granted.map(toEntry).find((e) => e.name === name)
  const without = (name: string) => granted.filter((e) => toEntry(e).name !== name)
  const enabled = servers.filter((name) => isCore(name) || entryOf(name))
  const available = servers.filter((name) => !enabled.includes(name))

  const add = (name: string) => (
    edit({ extraMcpServers: [...without(name), removed.current[name] ?? { name, ...NEW_ENTRY }] })
  )
  const remove = (name: string) => {
    const entry = entryOf(name)
    if (entry) removed.current[name] = entry
    edit({ extraMcpServers: without(name) })
  }
  const setAgents = (name: string, agents: Agent[]) => (
    edit({ extraMcpServers: granted.map((e) => (toEntry(e).name === name ? { ...toEntry(e), agents } : e)) })
  )

  const refresh = async (name: string) => {
    setRefreshing(name)
    const result = await discoverMcpTools(name)
    setTools((prev) => {
      const before = prev[name]
      // A failure adds its reason and keeps the tools already shown.
      const next = result.errorCode && before ? { ...before, errorCode: result.errorCode, status: undefined } : result
      return { ...prev, [name]: next }
    })
    setRefreshing(null)
  }

  const toggle = (name: string) => {
    const opening = expanded !== name
    setExpanded(opening ? name : null)
    if (opening && !tools[name]) void refresh(name)
  }

  return (
    <Section title={i18nT('apps.mochi.settingsPanel.mcp_title')}>
      <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 6 }}>
        {i18nT('apps.mochi.settingsPanel.mcp_desc', { name: config.petName || 'Mochi' })}
      </div>
      <div style={{
        background: 'var(--bg-input)', border: '1px solid var(--border)', borderRadius: 10, padding: '8px 10px',
        display: 'flex', flexDirection: 'column', gap: 4,
      }}>
        {enabled.map((name) => {
          const entry = entryOf(name) ?? { name, ...NEW_ENTRY }
          const open = expanded === name
          return (
            <div key={name}>
              <div style={{
                position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                padding: '4px 6px', borderRadius: 6,
              }}>
                <button type="button" aria-expanded={open} onClick={() => toggle(name)} style={{
                  display: 'flex', alignItems: 'center', gap: 6, flex: 1, minWidth: 0,
                  padding: 0, border: 'none', borderRadius: 4, background: 'none',
                  color: 'inherit', font: 'inherit', textAlign: 'left', cursor: 'pointer',
                }}>
                  <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#22c55e', flexShrink: 0 }} />
                  <span style={{ fontSize: 12, color: 'var(--text)' }}>{name}</span>
                  {isCore(name) && <span style={{ fontSize: 10, color: 'var(--text-muted)', fontStyle: 'italic' }}>{i18nT('apps.mochi.settingsPanel.core')}</span>}
                  <span style={{ fontSize: 9, color: 'var(--text-muted)' }}>{agentLabel(entry.agents)}</span>
                  {/* The whole row opens it, with the remove button above. */}
                  <span aria-hidden="true" style={{ position: 'absolute', inset: 0, borderRadius: 6 }} />
                </button>
                <div style={{ display: 'flex', alignItems: 'center', gap: 4, position: 'relative', pointerEvents: 'none' }}>
                  {!isCore(name) && (
                    <button type="button" onClick={() => remove(name)}
                      aria-label={i18nT('apps.mochi.settingsPanel.remove_server', { name })} style={{
                        background: 'none', border: 'none', color: 'var(--text-muted)',
                        cursor: 'pointer', fontSize: 11, padding: '2px 6px', borderRadius: 4,
                        display: 'inline-flex', alignItems: 'center', pointerEvents: 'auto',
                      }}><X size={12} /></button>
                  )}
                  <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}</span>
                </div>
              </div>
              {open && (
                <ServerDetail entry={entry} core={isCore(name)} tools={tools[name]} refreshing={refreshing === name}
                  onRefresh={() => void refresh(name)} onAgents={(agents) => setAgents(name, agents)} />
              )}
            </div>
          )
        })}
        {available.length > 0 && (
          <>
            <div style={{ height: 1, background: 'var(--border)', margin: '4px 0' }} />
            <div style={{ fontSize: 10, color: 'var(--text-muted)', padding: '2px 6px' }}>
              {i18nT('apps.mochi.settingsPanel.mcp_available')}:
            </div>
            {available.map((name) => (
              <div key={name} style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                padding: '4px 6px', borderRadius: 6,
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <div style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--border)', flexShrink: 0 }} />
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{name}</span>
                </div>
                <button onClick={() => add(name)} style={{
                  background: 'var(--accent-glow)', border: '1px solid var(--accent)',
                  color: 'var(--accent)', cursor: 'pointer', fontSize: 10, padding: '2px 8px',
                  borderRadius: 4, fontWeight: 600,
                }}><Plus size={10} style={{ display: 'inline', verticalAlign: '-1px', marginRight: 2 }} />{i18nT('apps.mochi.settingsPanel.mcp_add')}</button>
              </div>
            ))}
          </>
        )}
      </div>
    </Section>
  )
}
