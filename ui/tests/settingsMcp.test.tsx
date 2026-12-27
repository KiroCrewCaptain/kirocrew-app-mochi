/** The MCP servers section: who may use each server, its tools, and what a failure says. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SettingsPanel } from '../src/settings/SettingsPanel'
import { discoverMcpTools } from '../src/settings/settingsApi'
import { answers, installHost, openSection, probes, refusal, removeHost, saveButton, saves, STORED } from './settingsHarness'

beforeEach(() => { installHost() })
afterEach(removeHost)

const entry = (name: string, over = {}) => ({ name, agents: ['chat'], autoApprove: [], disabledTools: [], ...over })
const names = (...list: string[]) => ({ servers: list.map((name) => ({ name })) })
const tools = (...list: string[]) => ({ tools: list.map((name) => ({ name })), status: 'ok', cached: false })

async function mount(servers: unknown, extraMcpServers: unknown[] = []) {
  answers['GET /settings'] = { ...STORED, extraMcpServers }
  answers['GET /mcp-servers'] = servers
  render(<SettingsPanel onClose={() => {}} />)
  await screen.findByRole('button', { name: 'General' })
  openSection('MCP Servers')
  await act(async () => {})
}

const expand = async () => {
  fireEvent.click(await screen.findByRole('button', { expanded: false }))
  await act(async () => {})
}
const save = async () => {
  fireEvent.click(saveButton())
  await waitFor(() => expect(saves).toHaveLength(1))
  return saves[0].extraMcpServers
}

describe('the list of servers', () => {
  it('says that it is loading, then where to add one', async () => {
    let land: (v: unknown) => void = () => {}
    await mount(new Promise((r) => { land = r }))
    expect(screen.getByText('Loading servers\u2026')).toBeInTheDocument()
    await act(async () => land(names()))
    expect(screen.getByText(/Add one in Kiro Crew Customize \u2192 MCP Servers/)).toBeInTheDocument()
  })

  it('never reads as empty when it could not be read, and changes no grant', async () => {
    await mount(refusal(503, {}), [entry('b')])
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong')
    expect(screen.queryByText(/No MCP servers are configured/)).toBeNull()
    openSection('General')
    fireEvent.change(screen.getByDisplayValue('Mochi'), { target: { value: 'Tofu' } })
    fireEvent.click(saveButton())
    await waitFor(() => expect(saves).toEqual([{ petName: 'Tofu' }]))
  })

  it("adds a server, and offers no removal of Mochi's and Kiro Crew's own", async () => {
    await mount(names('mochi:mochi', 'kirocrew-core', 'kirocrew-cron', 'b'))
    expect(screen.getAllByText('core')).toHaveLength(3)
    expect(screen.queryByRole('button', { name: /Remove/ })).toBeNull()
    expect(screen.getByText('Available to add:')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    expect(screen.getByRole('button', { name: 'Remove b' })).toBeInTheDocument()
    expect(await save()).toEqual([entry('b')])
  })

  it('removes one, and keeps one that is not on the list', async () => {
    await mount(names('b'), ['gone', entry('b')])
    fireEvent.click(screen.getByRole('button', { name: 'Remove b' }))
    expect(screen.getByRole('button', { name: 'Add' })).toBeInTheDocument()
    expect(await save()).toEqual(['gone'])
  })

  it('gives a server that is added again what it was set to', async () => {
    const b = entry('b', { agents: ['bg'], autoApprove: ['read'], disabledTools: ['rm'] })
    await mount(names('b'), [b])
    fireEvent.click(screen.getByRole('button', { name: 'Remove b' }))
    expect(saveButton()).toBeEnabled()
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    expect(saveButton()).toBeDisabled()
  })

  it.each(['{Enter}', ' '])('removes from the keyboard (%s) without opening the row', async (key) => {
    const user = userEvent.setup()
    await mount(names('b'), [entry('b')])
    const remove = screen.getByRole('button', { name: 'Remove b' })
    expect(remove.parentElement?.closest('button, [role="button"]')).toBeNull()
    remove.focus()
    await user.keyboard(key)
    expect(await screen.findByRole('button', { name: 'Add' })).toBeInTheDocument()
    expect(probes).toEqual([])
  })
})

describe('an open server', () => {
  it('reads its tools once and groups them by what is stored', async () => {
    answers['POST /mcp-tools/b'] = { ...tools('read', 'rm', 'write'), cached: true }
    await mount(names('b'), [entry('b', { autoApprove: ['read'], disabledTools: ['rm', 'gone'] })])
    await expand()
    const group = (label: string) => screen.getByText(label).parentElement as HTMLElement
    expect(within(group('Auto-approved')).getByText('read')).toBeInTheDocument()
    expect(within(group('Disabled')).getByText('rm')).toBeInTheDocument()
    expect(within(group('Needs approval')).getByText('write')).toBeInTheDocument()
    expect(within(group('Stale (removed from server)')).getByText('gone')).toBeInTheDocument()
    expect(screen.getByText('(cached \u2014 may be stale)')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { expanded: true }))
    await expand()
    expect(probes).toEqual(['/mcp-tools/b'])
  })

  it('opens and closes from the keyboard, and a built-in one has no switches', async () => {
    const user = userEvent.setup()
    await mount(names('mochi:mochi'))
    screen.getByRole('button', { expanded: false }).focus()
    await user.keyboard('x')
    expect(screen.queryByText('Refresh Tools')).toBeNull()
    await user.keyboard('{Enter}')
    expect(await screen.findByText('Refresh Tools')).toBeInTheDocument()
    expect(screen.queryByRole('switch')).toBeNull()
    await user.keyboard(' ')
    expect(screen.queryByText('Refresh Tools')).toBeNull()
  })

  it('is granted to the chat, to background work, or to both; the tool choices stay', async () => {
    await mount(names('b'), [entry('b', { autoApprove: ['read'] })])
    await expand()
    const [chat, bg] = screen.getAllByRole('switch')
    expect([chat, bg].map((s) => s.getAttribute('aria-checked'))).toEqual(['true', 'false'])
    fireEvent.keyDown(bg, { key: 'Enter' })
    expect(screen.getByText('Chat + BG')).toBeInTheDocument()
    fireEvent.click(chat)
    expect(screen.getByText('BG only')).toBeInTheDocument()
    expect(await save()).toEqual([entry('b', { agents: ['bg'], autoApprove: ['read'] })])
  })

  it('has a labelled tab list, whose selected tab names its panel', async () => {
    answers['POST /mcp-tools/b'] = tools('read')
    await mount(names('b'), [entry('b')])
    await expand()
    const tabs = within(screen.getByRole('tablist', { name: 'b' })).getAllByRole('tab')
    expect(tabs.map((t) => t.textContent)).toEqual(['Chat Tools', 'Background Tools'])
    const state = () => tabs.map((t) => [t.getAttribute('aria-selected'), t.tabIndex, t.hasAttribute('aria-controls')])
    expect(state()).toEqual([['true', 0, true], ['false', -1, false]])
    const panel = screen.getByRole('tabpanel', { name: 'Chat Tools' })
    expect(tabs[0].getAttribute('aria-controls')).toBe(panel.id)
    expect(within(panel).getByText('Needs approval')).toBeInTheDocument()
    fireEvent.click(tabs[1])
    expect(state()).toEqual([['false', -1, false], ['true', 0, true]])
    act(() => tabs[1].focus())
    for (const [key, at] of [['ArrowRight', 0], ['ArrowLeft', 1], ['Home', 0], ['End', 1]] as const) {
      fireEvent.keyDown(document.activeElement as Element, { key })
      expect(tabs[at]).toHaveAttribute('aria-selected', 'true')
      expect(tabs[at]).toHaveFocus()
    }
  })

  it('keeps the focus on Refresh Tools while it runs, and a press then does nothing', async () => {
    answers['POST /mcp-tools/b'] = tools()
    await mount(names('b'), [entry('b')])
    await expand()
    const button = screen.getByRole('button', { name: 'Refresh Tools' })
    let land: (v: unknown) => void = () => {}
    answers['POST /mcp-tools/b'] = new Promise((r) => { land = r })
    button.focus()
    fireEvent.click(button)
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).toHaveTextContent('Refreshing...')
    expect(button).toBeEnabled()
    expect(button).toHaveFocus()
    fireEvent.click(button)
    await act(async () => land(tools('read')))
    expect(probes).toHaveLength(2)
    expect(button).not.toHaveAttribute('aria-disabled')
    expect(screen.getByText('read')).toBeInTheDocument()
  })

  it('says why a refresh failed beside the tools it had', async () => {
    answers['POST /mcp-tools/b'] = tools('read')
    await mount(names('b'), [entry('b')])
    await expand()
    answers['POST /mcp-tools/b'] = refusal(409, { code: 'server_disabled' })
    fireEvent.click(screen.getByRole('button', { name: 'Refresh Tools' }))
    expect(await screen.findByText(/This server is disabled. Enable it in Kiro Crew Customize/)).toBeInTheDocument()
    expect(screen.getByText('read')).toBeInTheDocument()
  })

  it.each([
    ['server_not_found', /no longer configured/], ['probe_in_progress', /Already discovering/],
    ['probe_failed', /didn't respond/], ['http_405', /Couldn't load tools/],
  ])('has a text for the code %s', async (code, text) => {
    answers['POST /mcp-tools/b'] = refusal(409, { code })
    await mount(names('b'), [entry('b')])
    await expand()
    expect(screen.getByText(text)).toBeInTheDocument()
  })

  it('reads as not verified, not as an error, when the server wants a sign-in', async () => {
    answers['POST /mcp-tools/b'] = { tools: [], status: 'needs_auth' }
    await mount(names('b'), [entry('b')])
    await expand()
    const status = screen.getByRole('status')
    expect(status).toHaveTextContent('Not verified')
    expect(status.title).toContain('b')
  })
})

describe('discoverMcpTools', () => {
  const answer = async (value: unknown, name = 'srv') => {
    answers[`POST /mcp-tools/${encodeURIComponent(name)}`] = value
    return discoverMcpTools(name)
  }

  it('posts to the server by its encoded name', async () => {
    expect(await answer(tools('a'), 'a/b c')).toEqual({ tools: [{ name: 'a' }], fromCache: false })
    expect(probes).toEqual(['/mcp-tools/a%2Fb%20c'])
  })

  it("answers a code and never the server's text", async () => {
    const none = { tools: [], fromCache: false }
    expect(await answer(refusal(409, { code: 'server_disabled', error: 'secret' }))).toEqual({ ...none, errorCode: 'server_disabled' })
    expect(await answer(refusal(405, {}))).toEqual({ ...none, errorCode: 'http_error' })
    expect(await answer({ tools: [], status: 'error' })).toEqual({ ...none, errorCode: 'probe_failed' })
    expect(await answer(new Error('boom at 10.0.0.1'))).toEqual({ ...none, errorCode: 'network' })
    expect(await answer({ tools: [], status: 'needs_auth' })).toEqual({ ...none, status: 'needs_auth' })
  })
})
