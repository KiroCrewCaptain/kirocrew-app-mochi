/** Recording a shortcut: the keys it takes, the one it binds, and each refusal. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { ShortcutsSection } from '../src/settings/ShortcutsSection'
import { installHost, press, removeHost, shortcut } from './settingsHarness'

let bridge: ReturnType<typeof installHost>
beforeEach(() => { bridge = installHost() })
afterEach(removeHost)

const field = (label: string) => screen.getByText(label).parentElement as HTMLElement
const record = (label: string) => fireEvent.click(within(field(label)).getByRole('button', { name: 'Record a shortcut' }))

async function mount() {
  render(<ShortcutsSection />)
  await screen.findByText('Screen Capture')
}

describe('the shortcuts', () => {
  it('show one chip per key, for the three in order', async () => {
    await mount()
    const labels = ['Screen Capture', 'Toggle Window', 'Hide All']
    const all = document.body.textContent ?? ''
    expect(labels.map((l) => all.indexOf(l))).toEqual([...labels.map((l) => all.indexOf(l))].sort((a, b) => a - b))
    for (const key of ['Alt', 'Shift', 'X']) expect(within(field('Screen Capture')).getByText(key)).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('bind the pressed chord at once, in one order whatever was pressed first', async () => {
    await mount()
    record('Screen Capture')
    expect(screen.getByText('Press keys...')).toBeInTheDocument()
    await press('k', 'Shift', 'Control')
    expect(bridge.setShortcut).toHaveBeenCalledExactlyOnceWith('screen-capture', 'CommandOrControl+Shift+K')
    expect(within(field('Screen Capture')).getByText('K')).toBeInTheDocument()
    expect(within(field('Hide All')).getByText('H')).toBeInTheDocument()
    expect(screen.queryByText('Press keys...')).toBeNull()
  })

  it.each([
    [{ key: '!', code: 'Digit1' }, '1'],
    [{ key: '\u02db', code: 'KeyX' }, 'X'],
    [{ key: 'ArrowUp', code: 'ArrowUp' }, 'Up'],
    [{ key: ' ', code: 'Space' }, 'Space'],
    [{ key: 'F5', code: 'F5' }, 'F5'],
  ])('name the key of %j as the desktop app does', async (key, name) => {
    await mount()
    record('Hide All')
    await press('Alt', 'Shift', key)
    expect(bridge.setShortcut).toHaveBeenCalledExactlyOnceWith('hide-all', `Alt+Shift+${name}`)
  })

  it.each([
    [['Shift'], 'Need a non-modifier key'],
    [['Shift', 'a', 'b'], 'Only one non-modifier key allowed'],
    [['q'], 'Invalid combo'],
    // The fourth key is not taken.
    [['Control', 'Shift', 'Alt', 'z'], 'Need a non-modifier key'],
  ])('refuse %j and keep listening', async (keys, message) => {
    await mount()
    record('Screen Capture')
    await press(...keys)
    expect(screen.getByText(message)).toBeInTheDocument()
    expect(screen.getByText('Press keys...')).toBeInTheDocument()
    expect(bridge.setShortcut).not.toHaveBeenCalled()
  })

  it('leave the binding alone when the recording is cancelled', async () => {
    await mount()
    record('Screen Capture')
    fireEvent.keyDown(window, { key: 'Control' })
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await press('Control', 'Shift', 'j')
    expect(bridge.setShortcut).not.toHaveBeenCalled()
    expect(within(field('Screen Capture')).getByText('X')).toBeInTheDocument()
  })
})

describe('a refusal', () => {
  it.each(['in-use', 'unavailable'])('for a chord that is %s names the shortcut and keeps its keys', async (reason) => {
    bridge.setShortcut.mockResolvedValueOnce({ ok: false, reason })
    await mount()
    record('Hide All')
    await press('Control', 'Shift', 'j')
    expect(screen.getByRole('alert')).toHaveTextContent('Another app already owns this key: Hide All.')
    expect(within(field('Hide All')).getByText('H')).toBeInTheDocument()

    record('Hide All')
    await press('Control', 'Shift', 'k')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it.each([{ ok: false, reason: 'refused' }, { ok: false, reason: 'not-pressed' }, { ok: false }])(
    'for a chord no app may take is said at its field: %j', async (answer) => {
      bridge.setShortcut.mockResolvedValueOnce(answer)
      await mount()
      record('Hide All')
      await press('Control', 'j')
      expect(within(field('Hide All')).getByText('Invalid combo')).toBeInTheDocument()
      expect(screen.queryByRole('alert')).toBeNull()
    })

  it('from before is shown on opening, and an unbound shortcut is not one', async () => {
    bridge.shortcuts.mockResolvedValue([
      shortcut('toggle-window', 'Alt+Shift+M', false), shortcut('hide-all', '', false), shortcut('screen-capture', 'Alt+Shift+X'),
    ])
    await mount()
    expect(screen.getByRole('alert')).toHaveTextContent('Another app already owns this key: Toggle Window.')
  })
})

describe('without shortcuts to change', () => {
  it.each(['an older desktop app', 'a refused list', 'none declared'])('says it needs the desktop app: %s', async (which) => {
    if (which === 'an older desktop app') Object.assign(bridge, { shortcuts: undefined })
    else bridge.shortcuts.mockResolvedValue(which === 'none declared' ? [] : null)
    render(<ShortcutsSection />)
    expect(await screen.findByText(/Changing the global shortcuts needs the desktop app/)).toBeInTheDocument()
    expect(screen.queryByRole('button')).toBeNull()
  })
})
