/** The Settings window: every section, what a save writes, and what a failure leaves. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { requestClose, onChange } from '../src/desktop/bridge'
import SettingsWindow from '../src/entries/settings'
import { setLanguageOverride } from '../src/host/i18n'
import { SettingsPanel } from '../src/settings/SettingsPanel'
import {
  answers, crew, crews, installHost, NO_STATS, openSection, order, refusal, removeHost, rename, saveButton, saves, STATS, STORED,
} from './settingsHarness'

const onClose = vi.fn()
let bridge: ReturnType<typeof installHost>

beforeEach(() => {
  onClose.mockReset()
  bridge = installHost()
})
afterEach(() => {
  removeHost()
  setLanguageOverride('')
})

async function mount() {
  const view = render(<SettingsPanel onClose={onClose} />)
  await screen.findByRole('button', { name: 'General' })
  // The desktop app's answer about the chosen Crew.
  await act(async () => {})
  return view
}

/** The option with this name. Its description is not part of the name. */
const option = (name: string) => screen.getByRole('radio', { name })

describe('loading', () => {
  it('shows only a spinner until the settings are read', async () => {
    let land: (v: unknown) => void = () => {}
    answers['GET /settings'] = new Promise((r) => { land = r })
    render(<SettingsPanel onClose={onClose} />)
    expect(screen.queryByRole('button')).toBeNull()
    await act(async () => land(STORED))
    expect(await screen.findByRole('button', { name: 'General' })).toBeInTheDocument()
  })

  it('shows the error screen, never a form of defaults, when they cannot be read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    answers['GET /settings'] = () => refusal(500, { error: 'disk' })
    render(<SettingsWindow />)
    expect(await screen.findByText('Something went wrong')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
    // The title bar closes it: there is nothing to ask about.
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(bridge.close).toHaveBeenCalledTimes(1)

    answers['GET /settings'] = STORED
    fireEvent.click(screen.getByRole('button', { name: 'Reload panel' }))
    expect(await screen.findByDisplayValue('Mochi')).toBeInTheDocument()
    expect(saves).toEqual([])
  })
})

describe('the section list', () => {
  const RAIL = [
    'General', 'Memories', 'Appearance', 'Behavior', 'Notifications', 'Background Activity', 'LLM Model',
    'MCP Servers', 'Shortcuts', 'Instances', 'About',
  ]

  it('marks exactly the open section, to the eye and as the current page', async () => {
    await mount()
    const rows = within(screen.getByRole('navigation')).getAllByRole('button')
    expect(rows.map((r) => r.textContent)).toEqual(RAIL)
    expect(rows[0]).toHaveAttribute('aria-current', 'page')
    for (const label of RAIL) {
      openSection(label)
      await act(async () => {})
      expect(rows.filter((r) => r.getAttribute('aria-current') === 'page').map((r) => r.textContent)).toEqual([label])
      expect(rows.filter((r) => r.style.fontWeight === '600').map((r) => r.textContent)).toEqual([label])
    }
  })
})

describe('general', () => {
  it('holds a new name until Save', async () => {
    await mount()
    expect(saveButton()).toBeDisabled()
    rename('Tofu')
    expect(saveButton()).toBeEnabled()
    rename('Mochi')
    expect(saveButton()).toBeDisabled()
    expect(saves).toEqual([])
  })

  it("offers Auto and the dashboard's thirteen languages", async () => {
    await mount()
    const select = screen.getByRole('combobox', { name: 'Language' }) as HTMLSelectElement
    expect(select.value).toBe('')
    expect([...select.options].map((o) => o.value)).toEqual(
      ['', 'en', 'zh-CN', 'hi', 'es', 'fr', 'bn', 'pt', 'ru', 'de', 'ja', 'tr', 'ko', 'it'])
    expect(select.options[0].text).toBe('Auto')
    fireEvent.change(select, { target: { value: 'tr' } })
    expect(saveButton()).toBeEnabled()
  })
})

describe('memories', () => {
  it('shows one row per count, with the streak in the time row', async () => {
    await mount()
    openSection('Memories')
    expect(await screen.findByText(/Together for/)).toHaveTextContent('4-day streak')
    expect(screen.getByText(/21 messages \(12 you · 9 Mochi\)/)).toBeInTheDocument()
    for (const text of [
      '340 steps', 'Looked at your screen 6 times', 'Peeked 3 times', 'Dragged 2 times', /Thought for/,
      'Latest: stayed up till 23:40', 'Earliest: up at 07:05', /Chattiest day: .* \(22 msgs\)/, 'Longest chat: 18 messages',
    ]) expect(screen.getByText(text)).toBeInTheDocument()
  })

  it('shows every mood with its share, an unknown one by its own name', async () => {
    await mount()
    openSection('Memories')
    const moods = (await screen.findByText('Moods:')).parentElement as HTMLElement
    expect(within(moods).getByText(/60%/)).toBeInTheDocument()
    expect(within(moods).getByText(/30%/)).toBeInTheDocument()
    expect(within(moods).getByText(/weird/)).toBeInTheDocument()
  })

  it('welcomes someone new, and is empty before the first count and without an answer', async () => {
    answers['GET /stats'] = { ...NO_STATS, companionSeconds: 60 }
    const view = await mount()
    openSection('Memories')
    expect(await screen.findByText('Your story with Mochi just began')).toBeInTheDocument()
    view.unmount()
    for (const answer of [NO_STATS, refusal(503, {})]) {
      answers['GET /stats'] = answer
      const next = await mount()
      openSection('Memories')
      expect(screen.queryByText(/just began|Together for/)).toBeNull()
      next.unmount()
    }
  })

  it('reads the counts again when the window gets the focus', async () => {
    await mount()
    openSection('Memories')
    answers['GET /stats'] = { ...STATS, walkSteps: 999 }
    fireEvent.focus(window)
    expect(await screen.findByText('999 steps')).toBeInTheDocument()
  })
})

describe('appearance, behavior and notifications', () => {
  it('opens the Avatars window and holds nothing', async () => {
    await mount()
    openSection('Appearance')
    fireEvent.click(screen.getByRole('button', { name: 'Appearance Gallery' }))
    expect(bridge.open).toHaveBeenCalledExactlyOnceWith('avatar')
    expect(saveButton()).toBeDisabled()
  })

  it('picks a behavior by mouse and by keyboard, and saves it as `mode`', async () => {
    await mount()
    openSection('Behavior')
    expect(option('Normal')).toHaveAttribute('aria-checked', 'true')
    expect(option('Quiet')).toHaveAccessibleDescription(/Minimal interruption/)
    fireEvent.click(option('Quiet'))
    expect(option('Quiet')).toHaveAttribute('aria-checked', 'true')
    expect(option('Normal')).toHaveAttribute('aria-checked', 'false')
    fireEvent.keyDown(option('Active'), { key: 'x' })
    expect(option('Active')).toHaveAttribute('aria-checked', 'false')
    fireEvent.keyDown(option('Active'), { key: ' ' })
    fireEvent.click(saveButton())
    await waitFor(() => expect(saves).toEqual([{ mode: 'active' }]))
  })

  it('flips both switches, by click, Space and Enter only', async () => {
    await mount()
    openSection('Notifications')
    const silent = () => screen.getByRole('switch', { name: 'Silent Background Agents' })
    const onTop = () => screen.getByRole('switch', { name: 'Chat Always on Top' })
    expect(silent()).toHaveAttribute('aria-checked', 'false')
    fireEvent.click(silent())
    expect(silent()).toHaveAttribute('aria-checked', 'true')
    expect(onTop()).toHaveAttribute('aria-checked', 'true')
    fireEvent.keyDown(onTop(), { key: ' ' })
    expect(onTop()).toHaveAttribute('aria-checked', 'false')
    fireEvent.keyDown(onTop(), { key: 'a' })
    expect(onTop()).toHaveAttribute('aria-checked', 'false')
    fireEvent.keyDown(onTop(), { key: 'Enter' })
    expect(onTop()).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(saveButton())
    await waitFor(() => expect(saves).toEqual([{ silentSubagents: true }]))
  })
})

describe('background activity', () => {
  it('saves a tier and leaves the behavior alone', async () => {
    await mount()
    openSection('Background Activity')
    expect(option('Balanced')).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(option('Economy'))
    fireEvent.click(saveButton())
    await waitFor(() => expect(saves).toEqual([{ activityTier: 'economy' }]))
  })

  it('shows the three counts, and nothing when they cannot be read', async () => {
    const view = await mount()
    openSection('Background Activity')
    await act(async () => {})
    expect(screen.queryByText(/this hour/)).toBeNull()
    answers['GET /bg-usage'] = { usage: { runsThisHour: 2, runsToday: 9, runs7d: 41 } }
    fireEvent.focus(window)
    expect(await screen.findByText(/2 this hour · 9 today · 41 in 7 days/)).toBeInTheDocument()
    view.unmount()
  })
})

describe('the background model', () => {
  const options = () => [...(screen.getByRole('combobox', { name: 'Background' }) as HTMLSelectElement).options].map((o) => o.text)

  it.each([
    ['is empty', []], ['cannot be read', refusal(503, { code: 'cold' })], ['lacks it', [{ model_name: 'one' }]],
  ])('shows the model that is set when the list %s, and keeps it', async (_case, list) => {
    answers['GET /settings'] = { ...STORED, bgModel: 'gone-id' }
    answers['GET /models'] = list
    await mount()
    openSection('LLM Model')
    await act(async () => {})
    expect(screen.getByRole('combobox', { name: 'Background' })).toHaveValue('gone-id')
    expect(options()).toEqual(['Auto (agent default)', ...(Array.isArray(list) ? list.map((m) => m.model_name) : []), 'gone-id'])
    openSection('General')
    rename('Tofu')
    fireEvent.click(saveButton())
    await waitFor(() => expect(saves).toEqual([{ petName: 'Tofu' }]))
  })

  it('shows only the default when nothing is set and there is no list', async () => {
    await mount()
    openSection('LLM Model')
    await act(async () => {})
    expect(options()).toEqual(['Auto (agent default)'])
  })

  it('saves the id of the model that was picked', async () => {
    answers['GET /models'] = [{ model_name: 'one' }, { model_name: 'gpt-y', model_id: 'gpt-y-id' }]
    await mount()
    openSection('LLM Model')
    const select = await screen.findByRole('combobox', { name: 'Background' }) as HTMLSelectElement
    await waitFor(() => expect([...select.options].map((o) => o.text)).toEqual(['Auto (agent default)', 'one', 'gpt-y']))
    fireEvent.change(select, { target: { value: 'gpt-y-id' } })
    fireEvent.click(saveButton())
    await waitFor(() => expect(saves).toEqual([{ bgModel: 'gpt-y-id' }]))
  })
})

describe('about', () => {
  it("opens the author's page by click and Enter, and underlines it under the pointer", async () => {
    await mount()
    openSection('About')
    expect(screen.getByText(/is a desktop companion built into Kiro Crew/)).toBeInTheDocument()
    const link = screen.getByRole('link', { name: 'buluoray' })
    fireEvent.click(link)
    fireEvent.keyDown(link, { key: 'Enter' })
    fireEvent.keyDown(link, { key: 'a' })
    expect(bridge.openExternal.mock.calls).toEqual([['https://github.com/buluoray'], ['https://github.com/buluoray']])
    fireEvent.mouseEnter(link)
    expect(link.style.textDecoration).toBe('underline')
    fireEvent.mouseLeave(link)
    expect(link.style.textDecoration).toBe('none')
  })
})

describe('Save', () => {
  it('writes only what changed, tells the other windows, then closes', async () => {
    const heard = vi.fn()
    const off = onChange('settings', heard)
    await mount()
    rename('Tofu')
    fireEvent.click(saveButton())
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
    // Not the appearance, the colours or the presets, which another window owns.
    expect(saves).toEqual([{ petName: 'Tofu' }])
    expect(heard).toHaveBeenCalledTimes(1)
    expect(bridge.broadcast).toHaveBeenCalledExactlyOnceWith({ changed: 'settings' })
    expect(bridge.chooseGateway).not.toHaveBeenCalled()
    expect(saveButton()).toBeDisabled()
    off()
  })

  it.each([
    ['a refusal', () => refusal(403, { error: 'owner only', code: 'owner_only' }), 'owner only'],
    ['no answer', () => new Error('offline'), 'offline'],
  ])('says so after %s, and keeps the edit and the window', async (_case, answer, reason) => {
    answers['POST /settings'] = answer
    await mount()
    rename('Tofu')
    openSection('Instances')
    fireEvent.click(await screen.findByRole('button', { name: /Remote crew/ }))
    fireEvent.click(saveButton())
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Save failed')
    expect(alert).toHaveTextContent(reason)
    expect(onClose).not.toHaveBeenCalled()
    expect(bridge.chooseGateway).not.toHaveBeenCalled()
    expect(bridge.broadcast).not.toHaveBeenCalled()
    expect(saveButton()).toBeEnabled()

    answers['POST /settings'] = {}
    fireEvent.click(saveButton())
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('an edit made while a save is on its way', () => {
  function holdSave() {
    let land: (v: unknown) => void = () => {}
    answers['POST /settings'] = new Promise((r) => { land = r })
    return () => act(async () => land({}))
  }

  it('stays, unsaved, in the open window', async () => {
    const land = holdSave()
    await mount()
    rename('Tofu')
    openSection('Instances')
    fireEvent.click(await screen.findByRole('button', { name: /Remote crew/ }))
    openSection('General')
    fireEvent.click(saveButton())
    rename('Tofu 2')
    await land()
    expect(saves).toEqual([{ petName: 'Tofu' }])
    expect(onClose).not.toHaveBeenCalled()
    // A move to the Crew would close the window, so it waits for the next save.
    expect(bridge.chooseGateway).not.toHaveBeenCalled()
    expect(screen.getByDisplayValue('Tofu 2')).toBeInTheDocument()

    answers['POST /settings'] = {}
    fireEvent.click(saveButton())
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
    expect(saves[1]).toEqual({ petName: 'Tofu 2' })
    expect(bridge.chooseGateway).toHaveBeenCalledExactlyOnceWith('remote-1')
  })

  it('is none when it was taken back', async () => {
    const land = holdSave()
    await mount()
    rename('Tofu')
    fireEvent.click(saveButton())
    rename('Tofu 2')
    rename('Tofu')
    await land()
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

describe('the choice of a Crew', () => {
  async function pickRemote() {
    openSection('Instances')
    fireEvent.click(await screen.findByRole('button', { name: /Remote crew/ }))
  }

  it('is made on Save, after the settings are stored', async () => {
    await mount()
    rename('Tofu')
    await pickRemote()
    expect(bridge.chooseGateway).not.toHaveBeenCalled()
    fireEvent.click(saveButton())
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
    expect(bridge.chooseGateway).toHaveBeenCalledExactlyOnceWith('remote-1')
    expect(order).toEqual(['save', 'crew'])
  })

  it('opens Instances to say when the Crew has not answered, with nothing left to save', async () => {
    bridge.chooseGateway.mockResolvedValue({ ok: false, chosen: 'remote-1', showing: 'self' })
    await mount()
    await pickRemote()
    openSection('General')
    fireEvent.click(saveButton())
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not switch instance right now')
    expect(screen.getByRole('button', { name: 'Instances' })).toHaveAttribute('aria-current', 'page')
    expect(onClose).not.toHaveBeenCalled()
    // The choice is kept, so there is no edit to take back.
    expect(saveButton()).toBeDisabled()
    expect(saves).toEqual([])
  })

  it('stays an unsaved edit when the desktop app refused it', async () => {
    bridge.chooseGateway.mockResolvedValue({ ok: false })
    await mount()
    await pickRemote()
    fireEvent.click(saveButton())
    expect(await screen.findByRole('alert')).toHaveTextContent('Save failed')
    expect(screen.queryByText(/your choice is saved/)).toBeNull()
    expect(saveButton()).toBeEnabled()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('does not replace a pick made before the current choice was known', async () => {
    let land: (v: ReturnType<typeof crews>) => void = () => {}
    bridge.listGateways.mockReturnValueOnce(new Promise((r) => { land = r }))
    await mount()
    await pickRemote()
    await act(async () => land(crews({ gateways: [crew('b', 'B')], chosen: 'b' })))
    fireEvent.click(saveButton())
    await waitFor(() => expect(bridge.chooseGateway).toHaveBeenCalledExactlyOnceWith('remote-1'))
  })

  it('needs the desktop app', async () => {
    Object.assign(bridge, { listGateways: undefined })
    await mount()
    openSection('Instances')
    expect(screen.getByText(/Choosing which instance the pet shows needs the desktop app/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /This computer/ })).toBeNull()
  })
})

describe('closing', () => {
  it('needs no question without an edit', async () => {
    await mount()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onClose).toHaveBeenCalledTimes(1)
    act(() => requestClose())
    expect(onClose).toHaveBeenCalledTimes(2)
    expect(screen.queryByText('Unsaved Changes')).toBeNull()
  })

  it.each([
    ['Cancel', () => fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))],
    ["the panel's close button", () => fireEvent.click(screen.getByRole('button', { name: 'Close' }))],
    ["the window's title bar", () => act(() => requestClose())],
  ])('asks about an edit from %s, and Discard writes nothing', async (_from, close) => {
    await mount()
    openSection('Behavior')
    openSection('General')
    rename('Tofu')
    close()
    expect(screen.getByText('Unsaved Changes')).toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }))
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(saves).toEqual([])
    expect(screen.getByDisplayValue('Mochi')).toBeInTheDocument()
    expect(saveButton()).toBeDisabled()
  })

  it("saves from the question, and asks nothing about a Crew's own answer", async () => {
    await mount()
    rename('Tofu')
    act(() => requestClose())
    fireEvent.click(screen.getAllByRole('button', { name: 'Save' })[1])
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
    expect(saves).toEqual([{ petName: 'Tofu' }])
    expect(screen.queryByText('Unsaved Changes')).toBeNull()
  })
})

describe('the window', () => {
  it('asks from its title bar, then closes', async () => {
    render(<SettingsWindow />)
    await screen.findByDisplayValue('Mochi')
    rename('Tofu')
    fireEvent.click(screen.getAllByRole('button', { name: 'Close' })[0])
    expect(bridge.close).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }))
    expect(bridge.close).toHaveBeenCalledExactlyOnceWith()
  })

  it('changes its language in place: an edit and the open section stay', async () => {
    bridge.chooseGateway.mockResolvedValue({ ok: false, chosen: 'remote-1' })
    render(<SettingsWindow />)
    await screen.findByDisplayValue('Mochi')
    openSection('Instances')
    fireEvent.click(await screen.findByRole('button', { name: /Remote crew/ }))
    openSection('General')
    fireEvent.change(screen.getByRole('combobox', { name: 'Language' }), { target: { value: 'de' } })
    answers['POST /settings'] = () => {
      answers['GET /settings'] = { ...STORED, language: 'de' }
      return {}
    }
    fireEvent.click(saveButton())
    // The message about the Crew is still there, now in German, and so is the title.
    await waitFor(() => expect(screen.getByRole('alert')).not.toHaveTextContent('Could not switch'))
    expect(screen.getAllByText('Einstellungen').length).toBeGreaterThan(1)
  })
})
