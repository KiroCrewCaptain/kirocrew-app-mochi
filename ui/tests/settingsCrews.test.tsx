/** The list of Crews: which are offered, what each row says, and when none can be. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { CrewsList, visibleCrews } from '../src/settings/CrewsList'
import { crew, crews, installHost, removeHost } from './settingsHarness'

let bridge: ReturnType<typeof installHost>
beforeEach(() => { bridge = installHost() })
afterEach(removeHost)

const gone = (id: string, state = 'disconnected') => crew(id, `Crew ${id}`, { state, connected: false, appEnabled: null })

async function mount(value = 'self', onChange = vi.fn()) {
  const view = render(<CrewsList value={value} onChange={onChange} />)
  await act(async () => {})
  return { ...view, onChange }
}

describe('visibleCrews', () => {
  it('are the connected ones, and the chosen one even when it went away', () => {
    const ids = (current: string) => visibleCrews([gone('a'), gone('b', 'error'), crew('c', 'C')], current).map((c) => c.id)
    expect(ids('self')).toEqual(['c'])
    expect(ids('a')).toEqual(['a', 'c'])
    expect(ids('c')).toEqual(['c'])
    expect(visibleCrews([], 'self')).toEqual([])
  })
})

describe('the list as a whole', () => {
  it('offers this computer while it is looking', () => {
    bridge.listGateways.mockReturnValue(new Promise(() => {}))
    render(<CrewsList value="self" onChange={() => {}} />)
    expect(screen.getByRole('button', { name: /This computer/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Looking for instances\u2026')).toBeInTheDocument()
  })

  it.each([
    [crews({ state: 'disabled', gateways: [] }), /Multi-instance is turned off/],
    [crews({ state: 'error', gateways: [] }), 'Could not read the instance list.'],
    [null, 'Could not read the instance list.'],
  ])('says which way it is empty: %j', async (view, text) => {
    bridge.listGateways.mockResolvedValue(view)
    await mount()
    expect(screen.getByText(text)).toBeInTheDocument()
    expect(screen.queryByText('Looking for instances\u2026')).toBeNull()
  })

  it('asks for a restart and still lists the Crews', async () => {
    bridge.listGateways.mockResolvedValue(crews({ state: 'inactive' }))
    await mount()
    expect(screen.getByText(/restart the gateway/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Remote crew/ })).toBeInTheDocument()
  })

  it('is read again every five seconds', async () => {
    vi.useFakeTimers()
    try {
      bridge.listGateways.mockResolvedValueOnce(crews({ gateways: [] }))
      const view = await mount()
      expect(screen.queryByRole('button', { name: /Remote crew/ })).toBeNull()
      await act(async () => { await vi.advanceTimersByTimeAsync(5000) })
      expect(screen.getByRole('button', { name: /Remote crew/ })).toBeInTheDocument()
      view.unmount()
      await vi.advanceTimersByTimeAsync(10_000)
      expect(bridge.listGateways).toHaveBeenCalledTimes(2)
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('a row', () => {
  it('is picked by click, Enter and Space, and by no other key', async () => {
    const { onChange } = await mount()
    const row = screen.getByRole('button', { name: /Remote crew/ })
    fireEvent.click(row)
    fireEvent.keyDown(row, { key: 'Enter' })
    fireEvent.keyDown(row, { key: ' ' })
    fireEvent.keyDown(row, { key: 'x' })
    fireEvent.click(screen.getByRole('button', { name: /This computer/ }))
    expect(onChange.mock.calls).toEqual([['remote-1'], ['remote-1'], ['remote-1'], ['self']])
  })

  it.each([
    ['connecting', 'connecting\u2026'], ['error', 'connection problem'], ['disconnected', 'not connected'],
  ])('of the chosen Crew stays marked while it is %s', async (state, text) => {
    bridge.listGateways.mockResolvedValue(crews({ gateways: [gone('a', state)] }))
    await mount('a')
    const row = screen.getByRole('button', { name: /Crew a/ })
    expect(row).toHaveAttribute('aria-pressed', 'true')
    expect(row).toHaveTextContent(text)
    expect(screen.getByText(/Turning Mochi off on another instance/)).toBeInTheDocument()
  })

  it('cannot be picked where Mochi is off, and can where that is not known', async () => {
    bridge.listGateways.mockResolvedValue(crews({
      gateways: [crew('off', 'Off', { appEnabled: false }), crew('unknown', 'Unknown', { appEnabled: null })],
    }))
    const { onChange } = await mount()
    const off = screen.getByRole('button', { name: /Mochi is turned off there/ })
    expect(off).toHaveAttribute('aria-disabled', 'true')
    expect(off).toHaveAttribute('tabindex', '-1')
    fireEvent.click(off)
    fireEvent.keyDown(off, { key: 'Enter' })
    expect(onChange).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Unknown' }))
    expect(onChange).toHaveBeenCalledExactlyOnceWith('unknown')
  })
})
