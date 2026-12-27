/** The Avatars window as the desktop app opens it: its bridge, title bar, language and content. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useEffect } from 'react'
import AvatarWindow from '../src/entries/avatar'
import { announceChange, onChange } from '../src/desktop/bridge'
import { currentLocale, i18nT, setLanguageOverride } from '../src/host/i18n'
import { stubLocale } from './stubs/app-sdk'

const mounted = vi.fn()
let broken = false

vi.mock('../src/GalleryPanel', () => ({
  GalleryPanel: function Gallery() {
    useEffect(() => { mounted() }, [])
    if (broken) throw new Error('art exploded')
    return <div data-testid="gallery">{i18nT('apps.mochi.gallery.title')}</div>
  },
}))

let settings: Record<string, unknown> | null = {}

function installBridge(level = 3) {
  const heard: ((from: string, message: unknown) => void)[] = []
  const bridge = {
    level, app: 'mochi', window: 'avatar', kind: 'panel',
    ready: vi.fn(), close: vi.fn(), open: vi.fn(), setHitRegions: vi.fn(), setFocusable: vi.fn(),
    onShortcut: () => () => {},
    ...(level > 1 ? {
      broadcast: vi.fn(),
      onMessage: (cb: (from: string, message: unknown) => void) => {
        heard.push(cb)
        return () => { heard.splice(heard.indexOf(cb), 1) }
      },
    } : {}),
  }
  ;(window as unknown as { kirocrewDesktopWindow?: unknown }).kirocrewDesktopWindow = bridge
  return { bridge, heard, say: (message: unknown) => act(async () => { for (const cb of [...heard]) cb('settings', message) }) }
}

const nextFrame = () => act(async () => { await new Promise((r) => requestAnimationFrame(() => r(null))) })

beforeEach(() => {
  mounted.mockClear()
  broken = false
  settings = {}
  vi.stubGlobal('fetch', vi.fn(async () =>
    settings ? new Response(JSON.stringify(settings)) : new Response('', { status: 503 })))
})

afterEach(() => {
  delete (window as unknown as { kirocrewDesktopWindow?: unknown }).kirocrewDesktopWindow
  setLanguageOverride('')
  vi.unstubAllGlobals()
})

describe('the Avatars window', () => {
  it('shows the gallery and is revealed after its first paint', async () => {
    const { bridge } = installBridge()
    render(<AvatarWindow />)
    expect(screen.getByTestId('gallery')).toBeInTheDocument()
    expect(screen.getByText('Choose your companion')).toBeInTheDocument()
    expect(document.getElementById('mochi-style-window')?.textContent).toContain('.mochi-window')
    expect(bridge.ready).not.toHaveBeenCalled()
    await nextFrame()
    expect(bridge.ready).toHaveBeenCalledTimes(1)
  })

  it('closes from its title bar', async () => {
    const { bridge } = installBridge()
    render(<AvatarWindow />)
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(bridge.close).toHaveBeenCalledExactlyOnceWith()
    await nextFrame()
  })

  it('renders nothing in a browser tab', () => {
    const view = render(<AvatarWindow />)
    expect(view.container.innerHTML).toBe('')
  })

  it('works on a bridge without messages', async () => {
    const { bridge } = installBridge(1)
    render(<AvatarWindow />)
    await nextFrame()
    expect(bridge.ready).toHaveBeenCalledTimes(1)
    expect(() => announceChange('packs')).not.toThrow()
  })

  it('keeps its title bar when the content fails to draw', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    installBridge()
    broken = true
    render(<AvatarWindow />)
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong')
    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument()
    broken = false
    fireEvent.click(screen.getByRole('button', { name: 'Reload panel' }))
    expect(screen.getByTestId('gallery')).toBeInTheDocument()
    await nextFrame()
  })
})

describe('changes from another window', () => {
  it('reach this window until it closes, and unknown messages do not', async () => {
    const { heard, say } = installBridge()
    const packs = vi.fn()
    const off = onChange('packs', packs)
    const view = render(<AvatarWindow />)
    await say({ changed: 'packs' })
    expect(packs).toHaveBeenCalledTimes(1)
    await say({ changed: 'toString' })
    await say(null)
    await say('packs')
    expect(packs).toHaveBeenCalledTimes(1)
    view.unmount()
    expect(heard).toHaveLength(0)
    off()
  })
})

describe('the window language', () => {
  it("is Mochi's own setting when there is one, and mounts the content again", async () => {
    installBridge()
    settings = { language: 'de' }
    render(<AvatarWindow />)
    expect(screen.getByTestId('gallery')).toHaveTextContent('Appearance Gallery')
    await waitFor(() => expect(mounted).toHaveBeenCalledTimes(2))
    expect(currentLocale()).toBe('de')
    expect(screen.getByTestId('gallery')).not.toHaveTextContent('Appearance Gallery')
  })

  it.each([[{ language: '' }], [{ language: 42 }], [{ language: 'xx' }], [null]])(
    "is the dashboard's for %j",
    async (stored) => {
      installBridge()
      stubLocale('fr')
      settings = stored as Record<string, unknown> | null
      render(<AvatarWindow />)
      await nextFrame()
      expect(currentLocale()).toBe('fr')
      expect(mounted).toHaveBeenCalledTimes(1)
    },
  )

  it('follows a change saved in another window, and keeps it when the read fails', async () => {
    const { say } = installBridge()
    render(<AvatarWindow />)
    await nextFrame()
    settings = { language: 'ja' }
    await say({ changed: 'settings' })
    await waitFor(() => expect(currentLocale()).toBe('ja'))
    settings = null
    await say({ changed: 'settings' })
    await nextFrame()
    expect(currentLocale()).toBe('ja')
  })
})
