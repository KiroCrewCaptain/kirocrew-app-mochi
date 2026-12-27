/** The chat window: Mochi's chat in the dashboard's own panel, and what Mochi puts around it. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import PanelWindow from '../src/entries/panel'
import { setLanguageOverride } from '../src/host/i18n'
import { splitPath } from '../src/panel/PinnedRail'
import type { WatchItem } from '../src/shared/watchlistTypes'
import { answers, installHost, posts, refusal, removeHost, STORED } from './settingsHarness'
import { FakeChannel } from './fakeChannel'
import { resetStubSdk, stubAppEvent, stubAttached, stubChatActivity, stubChatStatus, stubCreateChat, stubRequestDelete } from './stubs/app-sdk'

const NOW = Date.now()
const MIN = 60_000
const at = (mins: number) => new Date(NOW + mins * MIN).toISOString()

const item = (over: Partial<WatchItem> = {}): WatchItem => ({
  id: 'w-1', label: 'Ticket price', kind: 'url', target: 'https://example.invalid/tickets', status: 'watching', priority: 'normal',
  createdAt: at(-600), nextCheckAfter: at(9.5), checkCount: 4, failCount: 0, maxFailCount: 10, maxWatchDurationHours: 168,
  checkIntervalMins: 10, notifyOnChange: true, autoComplete: true, source: 'chat', history: [], ...over,
})

const PIN = { path: '/srv/notes/plan.md', label: 'plan.md', pinnedAt: 1 }

let bridge: ReturnType<typeof installPanel>
function installPanel() {
  return Object.assign(installHost(), { window: 'panel', revealFile: vi.fn(), showSession: vi.fn(async () => true) })
}

const settle = () => act(async () => { await new Promise((r) => { setTimeout(r, 0) }) })
const publish = (event: string, data: unknown) => act(async () => stubAppEvent(event, data))
const chatSays = (status: Parameters<typeof stubChatStatus>[0]) => act(async () => stubChatStatus(status))
const click = (name: string | RegExp) => act(async () => { fireEvent.click(screen.getByRole('button', { name })) })
const sent = (path: string) => posts.filter(([p]) => p === path).map(([, body]) => body)
const bar = () => document.querySelector('.mochi-window-bar > span')?.textContent
const rail = () => screen.getByRole('region')
const row = (label: string) => screen.getByText(label).closest<HTMLElement>('.mochi-watch')!

async function mount() {
  const view = render(<PanelWindow />)
  await settle()
  return view
}
async function pick(name: RegExp | string) {
  await click('More actions')
  await act(async () => { fireEvent.click(screen.getByRole('menuitem', { name })) })
}

beforeEach(() => {
  window.localStorage.clear()
  resetStubSdk()
  FakeChannel.install()
  bridge = installPanel()
  Object.assign(answers, {
    'GET /pet-state': { state: 'idle', mood: 'neutral' }, 'GET /pinned': { pins: [] }, 'GET /watchlist': { items: [] },
    'GET /chat-pushes': { messages: [] },
    'POST /reset': { ok: true }, 'POST /pinned/unpin': { ok: true }, 'POST /pinned/mark-seen': { ok: true },
    'POST /watchlist/clear-completed': { cleared: 1 },
  })
})
afterEach(() => {
  removeHost()
  setLanguageOverride('')
})

describe('the chat', () => {
  it('is the dashboard\'s, on Mochi\'s own chat', async () => {
    await mount()
    expect(screen.getByTestId('chat').dataset).toMatchObject({ slot: 'mochi', only: 'true' })
    expect(stubCreateChat).not.toHaveBeenCalled()
  })

  it('is made when there is none, and shown', async () => {
    await mount()
    const before = screen.getByTestId('chat')
    await chatSays({ state: 'gone' })
    expect(stubCreateChat).toHaveBeenCalledExactlyOnceWith({ slotKey: 'mochi', agent: 'mochi' })
    expect(screen.getByTestId('chat')).not.toBe(before)
    // Shown and deleted later, it is made again.
    await chatSays({ state: 'shown', mids: [] })
    await chatSays({ state: 'gone' })
    expect(stubCreateChat).toHaveBeenCalledTimes(2)
  })

  it.each([
    ['the gateway refuses', () => { stubCreateChat.mockRejectedValue(new Error('403')) }, 1],
    ['it is gone again at once', () => {}, 1],
  ])('says so when %s, keeps the title bar, and tries again when asked', async (_why, arrange, calls) => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    arrange()
    await mount()
    await chatSays({ state: 'gone' })
    await chatSays({ state: 'gone' })
    expect(stubCreateChat).toHaveBeenCalledTimes(calls)
    expect(screen.queryByTestId('chat')).toBeNull()
    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument()
    fireEvent.click(within(screen.getByRole('alert')).getByRole('button'))
    expect(screen.getByTestId('chat')).toBeInTheDocument()
    quiet.mockRestore()
  })

  it('sends a web link to the browser', async () => {
    await mount()
    expect(fireEvent.click(screen.getByText('web link'))).toBe(false)
    expect(bridge.openExternal).toHaveBeenCalledExactlyOnceWith('https://example.com/page')
  })

  it('stays mounted while a rail or another language comes and goes', async () => {
    await mount()
    const chat = screen.getByTestId('chat')
    await click('Watch List')
    answers['GET /settings'] = { ...STORED, language: 'de' }
    await publish('mochi:color-map-changed', { args: [] })
    await settle()
    expect(screen.getByTestId('chat')).toBe(chat)
    expect(screen.getAllByRole('button', { name: 'Schließen' })).toHaveLength(2)
  })
})

describe('what Mochi says on its own', () => {
  const at = (hour: number) => new Date(2026, 4, 1, hour).getTime()
  const said = () => within(screen.getByRole('region', { name: 'Mochi' })).getAllByRole('article')
  const kept = (...messages: { content: string; timestamp: number }[]) => { answers['GET /chat-pushes'] = { messages } }

  it('takes no room while there is nothing', async () => {
    await mount()
    expect(screen.queryByRole('region')).toBeNull()
  })

  it('shows what came while the window was closed and what comes now, newest last, once each', async () => {
    kept({ content: '**Briefing**', timestamp: at(8) }, { content: 'Second', timestamp: at(9) })
    await mount()
    await publish('mochi:chat-push', { content: 'Third', timestamp: at(10) })
    await publish('mochi:chat-push', { content: 'Second', timestamp: at(9) })
    await publish('mochi:chat-push', { content: '', timestamp: at(11) })
    await publish('mochi:chat-push', {})
    expect(said().map((a) => within(a).getByTestId('markdown').firstChild?.textContent)).toEqual(['**Briefing**', 'Second', 'Third'])
    expect(said()[0].querySelector('time')?.textContent).toMatch(/May 1.*8:00|8:00.*May 1/)
    // The chat keeps its own room under it.
    expect(screen.getByRole('region', { name: 'Mochi' })).not.toContainElement(screen.getByTestId('chat'))
  })

  it('puts one away for good', async () => {
    kept({ content: 'First', timestamp: at(8) }, { content: 'Second', timestamp: at(9) })
    const view = await mount()
    await act(async () => { fireEvent.click(within(said()[0]).getByRole('button', { name: 'Dismiss message' })) })
    expect(said()).toHaveLength(1)
    view.unmount()
    await mount()
    expect(said()).toHaveLength(1)
    expect(said()[0]).toHaveTextContent('Second')
    // No longer listed, it is no longer remembered.
    kept()
    cleanup()
    await mount()
    expect(window.localStorage.getItem('mochi:messages-put-away')).toBe('[]')
  })

  it('goes with a reset', async () => {
    kept({ content: 'First', timestamp: at(8) })
    await mount()
    kept()
    await publish('mochi:color-map-changed', { args: [] })
    await settle()
    expect(screen.queryByRole('region')).toBeNull()
  })

  it('still shows what comes when the last ones cannot be read', async () => {
    answers['GET /chat-pushes'] = () => refusal(403, {})
    await mount()
    await publish('mochi:chat-push', { content: 'Now', timestamp: at(8) })
    expect(said()).toHaveLength(1)
  })

  it('sends its web links to the browser', async () => {
    kept({ content: 'See', timestamp: at(8) })
    await mount()
    fireEvent.click(screen.getByText('more'))
    expect(bridge.openExternal).toHaveBeenCalledExactlyOnceWith('https://example.com/more')
  })
})

describe('a picture from the snip window', () => {
  const picture = new Blob(['png'], { type: 'image/png' })
  const names = () => stubAttached.mock.calls.map(([files]) => files.map((f) => `${f.name} ${f.type}`))

  it('is asked for on opening, and goes into the composer once the chat is shown', async () => {
    const snip = new FakeChannel('mochi:snip')
    const heard: unknown[] = []
    snip.onmessage = ({ data }) => { heard.push(data) }
    await mount()
    expect(heard).toEqual([{ ask: true }])
    snip.postMessage({ picture, id: 7 })
    snip.postMessage({ picture, id: 7 })
    await settle()
    // Not taken yet: the snip window keeps it.
    expect(heard).toEqual([{ ask: true }])
    expect(stubAttached).not.toHaveBeenCalled()
    await chatSays({ state: 'shown', mids: [] })
    await chatSays({ state: 'shown', mids: ['a'] })
    expect(names()).toEqual([['snip-7.png image/png']])
    expect(heard.slice(1)).toEqual([{ took: 7 }])
    snip.postMessage({ picture, id: 7 })
    await settle()
    expect(names()).toHaveLength(1)
    expect(heard.slice(1)).toEqual([{ took: 7 }, { took: 7 }])
    snip.postMessage({ picture, id: 8 })
    await settle()
    expect(names()).toEqual([['snip-7.png image/png'], ['snip-8.png image/png']])
  })

  it('stays with the snip window when the chat closes before it took it', async () => {
    const snip = new FakeChannel('mochi:snip')
    const heard: unknown[] = []
    snip.onmessage = ({ data }) => { heard.push(data) }
    const first = await mount()
    snip.postMessage({ picture, id: 7 })
    await settle()
    first.unmount()
    expect(heard).toEqual([{ ask: true }])
    // Opened again, it asks again and gets it.
    await mount()
    expect(heard).toEqual([{ ask: true }, { ask: true }])
    snip.postMessage({ picture, id: 7 })
    await settle()
    await chatSays({ state: 'shown', mids: [] })
    expect(names()).toEqual([['snip-7.png image/png']])
    expect(heard.at(-1)).toEqual({ took: 7 })
  })
})

describe('the title bar', () => {
  it('names the pet, what it does and how it feels', async () => {
    answers['GET /settings'] = { ...STORED, petName: 'Tofu' }
    await mount()
    expect(bar()).toBe('Tofu · Idle')
    await publish('pet:state-change', { args: ['thinking'] })
    await publish('mochi:mood', { args: ['happy'] })
    expect(bar()).toBe('Tofu · Thinking · Happy')
    await publish('mochi:peeking', { peeking: true })
    expect(bar()).toMatch(/^Tofu · Peek/)
    await publish('mochi:peeking', { peeking: false })
    await publish('mochi:mood', { args: ['neutral'] })
    expect(bar()).toBe('Tofu · Thinking')
  })

  it('says what the chat does before what the backend says', async () => {
    await mount()
    const chat = (now: Parameters<typeof stubChatActivity>[0]) => act(async () => stubChatActivity(now))
    await chat('running')
    await publish('pet:state-change', { args: ['thinking'] })
    expect(bar()).toBe('Mochi · Working')
    await chat('approval')
    expect(bar()).toBe('Mochi · Approval Pending')
    await chat('question')
    expect(bar()).toBe('Mochi · Needs your answer')
    await chat('failed')
    expect(bar()).toBe('Mochi · Error')
    await chat('idle')
    expect(bar()).toBe('Mochi · Idle')
  })

  it('closes the window', async () => {
    await mount()
    await click('Close')
    expect(bridge.close).toHaveBeenCalledExactlyOnceWith()
  })
})

describe('the menu', () => {
  it('opens the other windows and the dashboard on this chat', async () => {
    await mount()
    await pick('Settings')
    await pick('Appearance Gallery')
    expect(bridge.open.mock.calls).toEqual([['settings'], ['avatar']])
    await pick(/Dashboard/)
    expect(bridge.showSession).toHaveBeenCalledExactlyOnceWith('mochi')
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('has the dashboard ask before the chat is deleted, and says when that failed', async () => {
    await mount()
    await pick('Delete chat history')
    expect(stubRequestDelete).toHaveBeenCalledExactlyOnceWith({ slotKey: 'mochi' })
    expect(screen.queryByRole('alert')).toBeNull()
    stubRequestDelete.mockResolvedValue('kept')
    await pick('Delete chat history')
    expect(screen.queryByRole('alert')).toBeNull()
    stubRequestDelete.mockRejectedValue(new Error('409'))
    await pick('Delete chat history')
    fireEvent.click(within(screen.getByRole('alert')).getByRole('button'))
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('a reset', () => {
  const dialog = () => screen.queryByRole('dialog')
  const confirm = () => act(async () => { fireEvent.click(within(dialog()!).getAllByRole('button')[1]) })
  const resets = () => vi.mocked(fetch).mock.calls.filter(([url]) => url === '/api/apps/mochi/reset').length

  it('takes what Mochi keeps, then has the dashboard ask about the chat', async () => {
    await mount()
    await pick(/^Reset/)
    expect(resets()).toBe(0)
    let answer = (_: 'deleted') => {}
    stubRequestDelete.mockReturnValue(new Promise((r) => { answer = r }))
    await confirm()
    expect(resets()).toBe(1)
    expect(bridge.broadcast).toHaveBeenCalledWith({ changed: 'settings' })
    expect(stubRequestDelete).toHaveBeenCalledExactlyOnceWith({ slotKey: 'mochi' })
    // The dashboard's question is on screen alone.
    expect(dialog()).toBeNull()
    await act(async () => answer('deleted'))
    expect(dialog()).toBeNull()
  })

  it.each([
    ['was kept', () => { stubRequestDelete.mockResolvedValue('kept') }],
    ['could not be deleted', () => { stubRequestDelete.mockRejectedValue(new Error('409')) }],
  ])('says so when the chat %s', async (_how, arrange) => {
    arrange()
    await mount()
    await pick(/^Reset/)
    await confirm()
    expect(within(dialog()!).getByRole('alert').textContent).toMatch(/the chat was not deleted/)
  })

  it('leaves the chat alone when it failed, and can be tried again', async () => {
    answers['POST /reset'] = () => refusal(500, { error: 'disk full' })
    await mount()
    await pick(/^Reset/)
    await confirm()
    expect(within(dialog()!).getByRole('alert')).toBeInTheDocument()
    expect(stubRequestDelete).not.toHaveBeenCalled()
    answers['POST /reset'] = { ok: true }
    await confirm()
    expect(stubRequestDelete).toHaveBeenCalledTimes(1)
    expect(dialog()).toBeNull()
  })

  it('offers no second try to a person it is refused to', async () => {
    answers['POST /reset'] = () => refusal(403, { code: 'owner_only' })
    await mount()
    await pick(/^Reset/)
    await confirm()
    expect(within(dialog()!).getAllByRole('button').map((b) => b.textContent)).toEqual(['Close'])
    expect(stubRequestDelete).not.toHaveBeenCalled()
  })

  it('is given up with Escape', async () => {
    await mount()
    await pick(/^Reset/)
    fireEvent.keyDown(dialog()!, { key: 'Escape' })
    expect(dialog()).toBeNull()
    expect(resets()).toBe(0)
  })
})

describe('the pinned files', () => {
  const open = async (pins: unknown[] = [PIN]) => {
    answers['GET /pinned'] = { pins }
    await mount()
    await click('Pinned Files')
  }

  it('lie by folder, and a press shows one in the file manager', async () => {
    await open([PIN, { path: 'C:\\work\\a.ts', label: '', pinnedAt: 2 }])
    expect(within(rail()).getByText('notes')).toBeInTheDocument()
    expect(within(rail()).getByText('work')).toBeInTheDocument()
    await click(PIN.path)
    expect(bridge.revealFile).toHaveBeenCalledExactlyOnceWith(PIN.path)
    expect(sent('/pinned/mark-seen')).toEqual([])
  })

  it('show a change until the person looks', async () => {
    await open()
    await publish('pinned:file-updated', { args: [{ path: PIN.path, updatedAt: 5 }] })
    expect(within(rail()).getByRole('img')).toBeInTheDocument()
    await click(PIN.path)
    expect(sent('/pinned/mark-seen')).toEqual([{ path: PIN.path }])
    expect(within(rail()).queryByRole('img')).toBeNull()
  })

  it('that were deleted can be neither shown nor unpinned', async () => {
    await open()
    await publish('pinned:file-deleted', { args: [{ path: PIN.path }] })
    expect(screen.getByRole('button', { name: PIN.path })).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Unpin plan.md' })).toBeNull()
  })

  it('go when unpinned, or say that they could not', async () => {
    await open()
    answers['POST /pinned/unpin'] = () => refusal(500, {})
    await click('Unpin plan.md')
    expect(screen.getByRole('alert')).toHaveTextContent('Save failed')
    expect(screen.getByRole('button', { name: PIN.path })).toBeInTheDocument()
    answers['POST /pinned/unpin'] = { ok: true }
    answers['GET /pinned'] = { pins: [] }
    await click('Unpin plan.md')
    expect(screen.queryByRole('button', { name: PIN.path })).toBeNull()
  })

  it('follow the backend, and say when they cannot be read', async () => {
    answers['GET /pinned'] = () => refusal(500, {})
    await mount()
    await click('Pinned Files')
    expect(within(rail()).getByRole('alert')).toBeInTheDocument()
    await publish('pinned:files-changed', { args: [[PIN]] })
    expect(screen.getByRole('button', { name: PIN.path })).toBeInTheDocument()
  })

  it.each([
    ['/a/b/c.md', '/a/b', 'c.md'], ['/c.md', '/', 'c.md'], ['C:\\a\\c.md', 'C:/a', 'c.md'], ['/a/b\\c.md', '/a', 'b\\c.md'],
  ])('split %s', (path, folder, name) => expect(splitPath(path)).toEqual({ folder, name }))
})

describe('the watch list', () => {
  const open = async (...items: WatchItem[]) => {
    answers['GET /watchlist'] = { items }
    await mount()
    await click('Watch List')
  }
  const stored = (...items: WatchItem[]) => { answers['POST /watchlist/update'] = { updated: true, items } }

  it('shows each item with its next check, kind and last result', async () => {
    await open(item({ lastResult: 'still 40' }), item({ id: 'w-2', label: 'Late', nextCheckAfter: at(-5) }), item({ id: 'w-3', label: 'Far', nextCheckAfter: at(124.5) }))
    expect(row('Ticket price')).toHaveTextContent(/10\s?m/)
    expect(row('Ticket price')).toHaveTextContent('still 40')
    expect(row('Late')).toHaveTextContent(/Checking soon/)
    expect(row('Far')).toHaveTextContent(/2\s?h.*5\s?m/)
    expect(within(rail()).getByText('3')).toBeInTheDocument()
  })

  it('is one rail with the pinned files, never both', async () => {
    await open()
    expect(within(rail()).getByText(/Mochi/)).toBeInTheDocument()
    await click('Pinned Files')
    expect(rail()).toHaveAccessibleName('Pinned Files')
    await click('Pinned Files')
    expect(screen.queryByRole('region')).toBeNull()
  })

  it('stops, finishes and reopens an item as the backend stored it', async () => {
    await open(item())
    stored(item({ status: 'done', completedAt: at(0) }))
    fireEvent.click(within(row('Ticket price')).getByRole('button', { name: 'Complete' }))
    await settle()
    expect(sent('/watchlist/update')).toEqual([{ update: [{ id: 'w-1', status: 'done' }] }])
    expect(screen.queryByText('Ticket price')).toBeNull()
    await click(/Show/)
    stored(item({ id: 'w-9' }))
    fireEvent.click(within(row('Ticket price')).getByRole('button', { name: 'Reopen' }))
    await settle()
    expect(sent('/watchlist/update').at(-1)).toEqual({ update: [{ id: 'w-1', status: 'watching' }] })
    stored(item({ status: 'cancelled', completedAt: at(0) }))
    fireEvent.click(within(row('Ticket price')).getByRole('button', { name: 'Stop watching' }))
    await settle()
    expect(sent('/watchlist/update').at(-1)).toEqual({ update: [{ id: 'w-9', status: 'cancelled' }] })
  })

  it('keeps an item the change failed for, and says so', async () => {
    await open(item())
    answers['POST /watchlist/update'] = () => refusal(500, {})
    fireEvent.click(within(row('Ticket price')).getByRole('button', { name: 'Complete' }))
    await settle()
    expect(screen.getByRole('alert')).toHaveTextContent('Save failed')
    expect(within(row('Ticket price')).getByRole('button', { name: 'Complete' })).toBeInTheDocument()
  })

  it('does not call an unread list empty, and follows the backend', async () => {
    answers['GET /watchlist'] = () => refusal(500, {})
    await mount()
    await click('Watch List')
    expect(within(rail()).getByRole('alert')).toBeInTheDocument()
    await publish('mochi:watchlist-changed', { items: [item()] })
    expect(row('Ticket price')).toBeInTheDocument()
  })

  it('offers no way back to a reminder that went off', async () => {
    await open(item({ kind: 'reminder', status: 'done', completedAt: at(-3000) }))
    await click(/Show/)
    expect(within(rail()).getByText('Earlier')).toBeInTheDocument()
    expect(within(row('Ticket price')).getAllByRole('button')).toHaveLength(1)
  })

  describe('clearing the finished', () => {
    const done = item({ status: 'done', completedAt: at(-5) })
    const ask = async () => {
      await open(done, item({ id: 'w-2', label: 'Other' }))
      await click(/Show/)
      await click('Clear all completed')
    }
    it('asks with the count, then does it', async () => {
      await ask()
      expect(screen.getByRole('dialog')).toHaveTextContent('1 completed item.')
      answers['GET /watchlist'] = { items: [item({ id: 'w-2', label: 'Other' })] }
      await click('Clear')
      expect(sent('/watchlist/clear-completed')).toHaveLength(1)
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(screen.queryByRole('button', { name: /completed/ })).toBeNull()
    })
    it('does nothing on no', async () => {
      await ask()
      await click('Keep them')
      expect(sent('/watchlist/clear-completed')).toEqual([])
    })
    it('says that nothing was deleted when it failed', async () => {
      answers['POST /watchlist/clear-completed'] = () => refusal(500, {})
      await ask()
      await click('Clear')
      expect(within(screen.getByRole('dialog')).getByRole('alert')).toHaveTextContent('Nothing was deleted')
      expect(within(screen.getByRole('dialog')).getAllByRole('button')).toHaveLength(1)
      expect(row('Ticket price')).toBeInTheDocument()
    })
  })

  describe('one item', () => {
    const openItem = async (over: Partial<WatchItem> = {}) => {
      await open(item(over))
      fireEvent.click(within(row('Ticket price')).getAllByRole('button')[0])
    }
    const interval = () => screen.getByRole('spinbutton')

    it('is edited, and only the edits are saved', async () => {
      await openItem({ notes: 'old' })
      const save = () => screen.getByRole('button', { name: 'Save' })
      expect(save()).toBeDisabled()
      fireEvent.change(screen.getByRole('textbox', { name: 'Notes' }), { target: { value: 'new' } })
      stored(item({ notes: 'new' }))
      await click('Save')
      expect(sent('/watchlist/update')).toEqual([{ update: [{ id: 'w-1', notes: 'new' }] }])
      expect(save()).toBeDisabled()
    })

    it('keeps an edit that was not stored', async () => {
      await openItem()
      answers['POST /watchlist/update'] = () => refusal(500, {})
      fireEvent.change(screen.getByRole('combobox', { name: 'Priority' }), { target: { value: 'high' } })
      await click('Save')
      expect(screen.getByRole('alert')).toHaveTextContent('Save failed')
      expect(screen.getByRole('combobox', { name: 'Priority' })).toHaveValue('high')
      expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
    })

    it.each([[10, 10, 'min'], [120, 2, 'hr'], [2880, 2, 'day'], [90, 90, 'min']])('shows an interval of %i minutes as %i %s', async (mins, shown, unit) => {
      await openItem({ checkIntervalMins: mins })
      expect(interval()).toHaveValue(shown)
      expect(screen.getByRole('button', { name: unit })).toHaveAttribute('aria-pressed', 'true')
    })

    it('saves an interval in minutes, never below the least', async () => {
      await openItem()
      fireEvent.change(interval(), { target: { value: '1' } })
      expect(interval()).toHaveValue(3)
      await click('hr')
      fireEvent.change(interval(), { target: { value: '4' } })
      stored(item({ checkIntervalMins: 240 }))
      await click('Save')
      expect(sent('/watchlist/update')).toEqual([{ update: [{ id: 'w-1', checkIntervalMins: 240 }] }])
    })

    it('has a time and no interval when it goes off once', async () => {
      await openItem({ kind: 'meeting', triggerAt: at(30) })
      expect(within(rail()).getByText('Trigger Time')).toBeInTheDocument()
      expect(screen.queryByRole('spinbutton')).toBeNull()
    })

    it('shows the checks that changed something, or all', async () => {
      await openItem({ history: [
        { checkedAt: at(-120), result: 'was 50', changed: true }, { checkedAt: at(-60), result: 'same', changed: false }, { checkedAt: at(-0.1), result: 'now 40', changed: true },
      ] })
      const text = () => rail().textContent ?? ''
      expect(text()).not.toContain('same')
      expect(text().indexOf('now 40')).toBeLessThan(text().indexOf('was 50'))
      await click(/3/)
      expect(text()).toContain('same')
    })

    it('goes back to the list when it was finished, or is gone', async () => {
      await openItem()
      stored(item({ status: 'done', completedAt: at(0) }))
      await click('Complete')
      expect(screen.queryByRole('button', { name: 'Back' })).toBeNull()
      await publish('mochi:watchlist-changed', { items: [item()] })
      fireEvent.click(within(row('Ticket price')).getAllByRole('button')[0])
      await publish('mochi:watchlist-changed', { items: [item({ id: 'w-2', label: 'Other' })] })
      expect(row('Other')).toBeInTheDocument()
    })

    it('unwinds with Escape, which the chat keeps for itself', async () => {
      await openItem()
      fireEvent.keyDown(screen.getByRole('textbox', { name: 'Message' }), { key: 'Escape' })
      expect(screen.getByRole('button', { name: 'Back' })).toBeInTheDocument()
      fireEvent.keyDown(document.body, { key: 'Escape' })
      expect(row('Ticket price')).toBeInTheDocument()
      fireEvent.keyDown(document.body, { key: 'Escape' })
      expect(screen.queryByRole('region')).toBeNull()
    })
  })
})
