/** The cat's colour panel: presets, single colours, saving and deleting a preset. */
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import type { CatPreset } from '../src/shared/catPresets'
import type { ColorMap } from '../src/shared/colorCustomizer'

const presetsGetColorMap = vi.fn<(avatarId: string) => Promise<ColorMap>>()
const presetsLoadCustom = vi.fn<() => Promise<CatPreset[]>>()
const presetsSaveCustom = vi.fn<(presets: CatPreset[]) => Promise<void>>()
const gallerySetColorMap = vi.fn<(avatarId: string, map: ColorMap) => Promise<void>>()

vi.mock('../src/mochiApi', () => ({
  api: { presetsGetColorMap, presetsLoadCustom, presetsSaveCustom, gallerySetColorMap },
}))

const { ColorCustomizerPanel } = await import('../src/ColorCustomizer')
const { BUILT_IN_CAT_PRESETS } = await import('../src/shared/builtInCatPresets')
const { applySvgColorMap } = await import('../src/shared/colorCustomizer')
const { toDataUri } = await import('../src/animationResolver')

const IDLE_SVG = [
  '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64">',
  '<path fill="#F9A85F" d="M0 0h10v10H0z" />',
  '<path fill="#FCD9B3" d="M2 2h4v4H2z" />',
  '<path stroke="#522210" d="M0 0L10 10" />',
  '<path fill="#123456" d="M8 8h2v2H8z" />',
  '</svg>',
].join('')

const BUILT_IN_NAMES = [
  'Orange Tabby', 'Tuxedo', 'Calico', 'Russian Blue', 'Siamese',
  'British Shorthair', 'White', 'Black', 'Tabby', 'Ragdoll',
]

function customPreset(over: Partial<CatPreset> = {}): CatPreset {
  return {
    id: 'custom-1',
    name: 'Sunset Kitty',
    description: '',
    colorMap: { '#F9A85F': '#FF0000' },
    swatches: ['#FF0000', '#F9A85F'],
    builtIn: false,
    ...over,
  }
}

function builtInMap(id: string): ColorMap {
  const found = BUILT_IN_CAT_PRESETS.find(p => p.id === id)
  if (!found) throw new Error(`no built-in preset ${id}`)
  return found.colorMap
}

async function flush(): Promise<void> {
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
}

async function renderPanel(): Promise<HTMLElement> {
  const { container } = render(<ColorCustomizerPanel idleSvgContent={IDLE_SVG} />)
  await flush()
  return container
}

function card(name: string): HTMLElement {
  return screen.getByRole('button', { name })
}

function tile(name: string): HTMLElement {
  const wrapper = card(name).parentElement
  if (!wrapper) throw new Error(`no preset tile for ${name}`)
  return wrapper
}

function colorInput(bodyPart: string): HTMLInputElement {
  return screen.getByLabelText(bodyPart) as HTMLInputElement
}

async function formClosed(): Promise<void> {
  await waitFor(() => expect(screen.queryByPlaceholderText('Preset name')).toBeNull())
}

function lastPersistedMap(): ColorMap {
  const calls = gallerySetColorMap.mock.calls
  expect(calls.length).toBeGreaterThan(0)
  return calls[calls.length - 1][1]
}

beforeEach(() => {
  vi.clearAllMocks()
  presetsGetColorMap.mockResolvedValue({})
  presetsLoadCustom.mockResolvedValue([])
  presetsSaveCustom.mockResolvedValue(undefined)
  gallerySetColorMap.mockResolvedValue(undefined)
})

describe('ColorCustomizerPanel: what is on screen after mount', () => {
  it('renders both sections, all ten built-in presets and one editor per source colour', async () => {
    const container = await renderPanel()

    expect(screen.getByText('Presets')).toBeTruthy()
    expect(screen.getByText('Manual')).toBeTruthy()
    for (const name of BUILT_IN_NAMES) expect(card(name)).toBeTruthy()

    expect(screen.getByAltText('final')).toBeTruthy()
    expect(screen.getByText('Current')).toBeTruthy()

    expect(colorInput('Body / Fur')).toBeTruthy()
    expect(colorInput('Tummy / Pads')).toBeTruthy()
    expect(colorInput('Outlines / Eyes')).toBeTruthy()
    expect(screen.getByText('#123456')).toBeTruthy()
    expect(container.querySelectorAll('input[type="color"]')).toHaveLength(4)

    expect(presetsGetColorMap).toHaveBeenCalledWith('default-mochi')
    expect(presetsLoadCustom).toHaveBeenCalled()
  })

  it('names each preset and colour input once, with the art left decorative', async () => {
    presetsLoadCustom.mockResolvedValue([customPreset()])
    const container = await renderPanel()

    for (const name of [...BUILT_IN_NAMES, 'Sunset Kitty']) {
      expect(screen.getByRole('button', { name }).querySelector('img')?.getAttribute('alt')).toBe('')
    }
    for (const part of ['Body / Fur', 'Tummy / Pads', 'Outlines / Eyes']) {
      expect(colorInput(part).closest('div')?.querySelector('img')?.getAttribute('alt')).toBe('')
    }
    const named = [...container.querySelectorAll('img')].filter(img => img.getAttribute('alt'))
    expect(named.map(img => img.getAttribute('alt'))).toEqual(['final'])
  })

  it('recolours the preview and pre-fills the inputs from the saved map', async () => {
    presetsGetColorMap.mockResolvedValue({ '#F9A85F': '#00FF00' })
    await renderPanel()

    expect(screen.getByAltText('final').getAttribute('src'))
      .toBe(toDataUri(applySvgColorMap(IDLE_SVG, { '#F9A85F': '#00FF00' })))
    expect(colorInput('Body / Fur').value.toLowerCase()).toBe('#00ff00')
    expect(colorInput('Tummy / Pads').value.toLowerCase()).toBe('#fcd9b3')
  })

  it('leaves the art alone when the saved map and the custom list are empty', async () => {
    await renderPanel()

    expect(screen.getByAltText('final').getAttribute('src')).toBe(toDataUri(IDLE_SVG))
    expect(colorInput('Body / Fur').value.toLowerCase()).toBe('#f9a85f')
    expect(screen.queryAllByRole('button', { name: 'Delete' })).toHaveLength(0)
    expect(gallerySetColorMap).not.toHaveBeenCalled()
  })

  it('shows a stored custom preset with a delete affordance the built-ins lack', async () => {
    presetsLoadCustom.mockResolvedValue([customPreset()])
    await renderPanel()

    expect(within(tile('Sunset Kitty')).getByRole('button', { name: 'Delete' })).toBeTruthy()
    expect(within(tile('Tuxedo')).queryByRole('button', { name: 'Delete' })).toBeNull()
  })

  it('previews a colourless custom preset as the unmodified art', async () => {
    presetsLoadCustom.mockResolvedValue([customPreset({ colorMap: {} })])
    await renderPanel()

    expect(card('Sunset Kitty').querySelector('img')?.getAttribute('src')).toBe(toDataUri(IDLE_SVG))
  })
})

describe('ColorCustomizerPanel: applying a preset', () => {
  it('marks the clicked preset active and persists its colour map', async () => {
    await renderPanel()

    fireEvent.click(card('Tuxedo'))

    expect(gallerySetColorMap).toHaveBeenCalledWith('default-mochi', builtInMap('tuxedo'))
    expect(card('Tuxedo').getAttribute('aria-pressed')).toBe('true')
    expect(card('Calico').getAttribute('aria-pressed')).toBe('false')
    expect(colorInput('Body / Fur').value.toLowerCase())
      .toBe(String(builtInMap('tuxedo')['#F9A85F']).toLowerCase())
  })

  it('activates a card from the keyboard with Enter and with Space, and ignores other keys', async () => {
    const user = userEvent.setup()
    await renderPanel()

    card('Siamese').focus()
    await user.keyboard('{Enter}')
    expect(lastPersistedMap()).toEqual(builtInMap('siamese'))
    expect(card('Siamese').getAttribute('aria-pressed')).toBe('true')

    card('Calico').focus()
    await user.keyboard(' ')
    expect(lastPersistedMap()).toEqual(builtInMap('calico'))
    expect(card('Calico').getAttribute('aria-pressed')).toBe('true')
    expect(card('Siamese').getAttribute('aria-pressed')).toBe('false')

    const before = gallerySetColorMap.mock.calls.length
    card('Ragdoll').focus()
    await user.keyboard('a')
    expect(gallerySetColorMap.mock.calls).toHaveLength(before)
  })

  it('merges a manual edit into the map and drops the active preset mark', async () => {
    await renderPanel()
    fireEvent.click(card('Tuxedo'))

    fireEvent.change(colorInput('Tummy / Pads'), { target: { value: '#010203' } })

    const persisted = lastPersistedMap()
    expect(persisted['#FCD9B3']).toBe('#010203')
    expect(persisted['#F9A85F']).toBe(builtInMap('tuxedo')['#F9A85F'])
    expect(card('Tuxedo').getAttribute('aria-pressed')).toBe('false')
    expect(colorInput('Tummy / Pads').value.toLowerCase()).toBe('#010203')
  })

  it('Reset clears the map, the active mark and the previews', async () => {
    presetsGetColorMap.mockResolvedValue({ '#F9A85F': '#00FF00' })
    await renderPanel()
    fireEvent.click(card('Tuxedo'))

    fireEvent.click(screen.getByRole('button', { name: 'Reset' }))
    await flush()

    expect(lastPersistedMap()).toEqual({})
    expect(card('Tuxedo').getAttribute('aria-pressed')).toBe('false')
    expect(screen.getByAltText('final').getAttribute('src')).toBe(toDataUri(IDLE_SVG))
    expect(colorInput('Body / Fur').value.toLowerCase()).toBe('#f9a85f')
  })
})

describe('ColorCustomizerPanel: saving the current colours as a preset', () => {
  it('opens the form on demand and writes nothing for a whitespace-only name', async () => {
    await renderPanel()
    expect(screen.queryByPlaceholderText('Preset name')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Save as Preset' }))
    const nameField = screen.getByPlaceholderText('Preset name')
    const confirm = screen.getByRole('button', { name: 'Save as Preset' })
    expect((confirm as HTMLButtonElement).disabled).toBe(true)

    fireEvent.change(nameField, { target: { value: '   ' } })
    expect((confirm as HTMLButtonElement).disabled).toBe(true)

    fireEvent.keyDown(nameField, { key: 'Enter' })
    await flush()
    expect(presetsSaveCustom).not.toHaveBeenCalled()
    expect(screen.getByPlaceholderText('Preset name')).toBeTruthy()
  })

  it('saves the edited colours under the typed name and shows the new card', async () => {
    await renderPanel()
    fireEvent.change(colorInput('Body / Fur'), { target: { value: '#00ff00' } })

    fireEvent.click(screen.getByRole('button', { name: 'Save as Preset' }))
    fireEvent.change(screen.getByPlaceholderText('Preset name'), { target: { value: 'Sunset Kitty' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save as Preset' }))
    await formClosed()
    expect(presetsSaveCustom).toHaveBeenCalled()

    const saved = presetsSaveCustom.mock.calls[0][0]
    expect(saved).toHaveLength(1)
    expect(saved[0].name).toBe('Sunset Kitty')
    expect(saved[0].builtIn).toBe(false)
    expect(saved[0].colorMap).toEqual({ '#F9A85F': '#00ff00' })
    expect(saved[0].swatches).toHaveLength(2)

    expect(card('Sunset Kitty')).toBeTruthy()
  })

  it('keeps the swatches as they are when two colours already differ', async () => {
    await renderPanel()
    fireEvent.change(colorInput('Body / Fur'), { target: { value: '#00ff00' } })
    fireEvent.change(colorInput('Tummy / Pads'), { target: { value: '#0000ff' } })

    fireEvent.click(screen.getByRole('button', { name: 'Save as Preset' }))
    fireEvent.change(screen.getByPlaceholderText('Preset name'), { target: { value: 'Two Tone' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save as Preset' }))
    await formClosed()

    expect(presetsSaveCustom.mock.calls[0][0][0].swatches).toEqual(['#00ff00', '#0000ff'])
  })

  it('saves on Enter, and Escape closes the form while keeping the typed name', async () => {
    await renderPanel()

    fireEvent.click(screen.getByRole('button', { name: 'Save as Preset' }))
    fireEvent.change(screen.getByPlaceholderText('Preset name'), { target: { value: 'Via Enter' } })
    fireEvent.keyDown(screen.getByPlaceholderText('Preset name'), { key: 'Enter' })
    await formClosed()
    expect(presetsSaveCustom.mock.calls[0][0][0].name).toBe('Via Enter')

    fireEvent.click(screen.getByRole('button', { name: 'Save as Preset' }))
    fireEvent.change(screen.getByPlaceholderText('Preset name'), { target: { value: 'Abandoned' } })
    fireEvent.keyDown(screen.getByPlaceholderText('Preset name'), { key: 'Escape' })
    expect(screen.queryByPlaceholderText('Preset name')).toBeNull()
    expect(presetsSaveCustom).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: 'Save as Preset' }))
    expect((screen.getByPlaceholderText('Preset name') as HTMLInputElement).value).toBe('Abandoned')
  })

  it('Cancel closes the form and discards the typed name', async () => {
    await renderPanel()

    fireEvent.click(screen.getByRole('button', { name: 'Save as Preset' }))
    fireEvent.change(screen.getByPlaceholderText('Preset name'), { target: { value: 'Discarded' } })
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByPlaceholderText('Preset name')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Save as Preset' }))
    expect((screen.getByPlaceholderText('Preset name') as HTMLInputElement).value).toBe('')
    expect(presetsSaveCustom).not.toHaveBeenCalled()
  })
})

describe('ColorCustomizerPanel: deleting a custom preset', () => {
  it('persists the shorter list and does not also apply the preset it sat on', async () => {
    presetsLoadCustom.mockResolvedValue([customPreset()])
    await renderPanel()

    fireEvent.click(within(tile('Sunset Kitty')).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(presetsSaveCustom).toHaveBeenCalledWith([]))

    await waitFor(() => expect(screen.queryByRole('button', { name: 'Sunset Kitty' })).toBeNull())
    expect(gallerySetColorMap).not.toHaveBeenCalled()
  })

  it.each(['{Enter}', ' '])('deletes from the keyboard (%s) without applying the preset', async (key) => {
    presetsLoadCustom.mockResolvedValue([customPreset()])
    const user = userEvent.setup()
    await renderPanel()

    const del = within(tile('Sunset Kitty')).getByRole('button', { name: 'Delete' })
    del.focus()
    await user.keyboard(key)
    await waitFor(() => expect(presetsSaveCustom).toHaveBeenCalledWith([]))

    await waitFor(() => expect(screen.queryByRole('button', { name: 'Sunset Kitty' })).toBeNull())
    expect(gallerySetColorMap).not.toHaveBeenCalled()
    expect(del.parentElement?.closest('button, [role="button"]')).toBeNull()
  })

  it('keeps the active mark when a DIFFERENT preset is deleted', async () => {
    presetsLoadCustom.mockResolvedValue([
      customPreset(),
      customPreset({ id: 'custom-2', name: 'Ocean Kitty', colorMap: { '#F9A85F': '#0000FF' } }),
    ])
    await renderPanel()

    fireEvent.click(card('Sunset Kitty'))
    expect(card('Sunset Kitty').getAttribute('aria-pressed')).toBe('true')

    fireEvent.click(within(tile('Ocean Kitty')).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(presetsSaveCustom).toHaveBeenCalled())

    const remaining = presetsSaveCustom.mock.calls[0][0]
    expect(remaining.map(p => p.id)).toEqual(['custom-1'])
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Ocean Kitty' })).toBeNull())
    expect(card('Sunset Kitty').getAttribute('aria-pressed')).toBe('true')
  })

  it('clears the active mark when the ACTIVE preset is deleted', async () => {
    presetsLoadCustom.mockResolvedValue([customPreset()])
    await renderPanel()

    fireEvent.click(card('Sunset Kitty'))
    expect(card('Sunset Kitty').getAttribute('aria-pressed')).toBe('true')

    fireEvent.click(within(tile('Sunset Kitty')).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Sunset Kitty' })).toBeNull())

    for (const name of BUILT_IN_NAMES) {
      expect(card(name).getAttribute('aria-pressed')).toBe('false')
    }
    expect(colorInput('Body / Fur').value.toLowerCase()).toBe('#ff0000')
  })
})

describe('ColorCustomizerPanel: saving when the stored values cannot be read', () => {
  const down = () => Promise.reject(new Error('settings down'))

  async function savePreset(name: string) {
    fireEvent.click(screen.getByRole('button', { name: 'Save as Preset' }))
    fireEvent.change(screen.getByRole('textbox'), { target: { value: name } })
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter' })
    await flush()
  }

  it('writes no preset while the saved ones are unread, and keeps them once they are', async () => {
    presetsLoadCustom.mockImplementation(down)
    await renderPanel()
    await savePreset('Newcomer')
    expect(screen.getByRole('alert')).toHaveTextContent('settings down')
    expect(presetsSaveCustom).not.toHaveBeenCalled()
    expect(screen.getByRole('textbox')).toHaveValue('Newcomer')

    presetsLoadCustom.mockResolvedValue([customPreset()])
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter' })
    await flush()
    expect(presetsSaveCustom.mock.calls[0][0].map(p => p.name)).toEqual(['Sunset Kitty', 'Newcomer'])
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('writes no single colour while the other colours are unread, and keeps them once they are', async () => {
    presetsGetColorMap.mockImplementation(down)
    await renderPanel()
    fireEvent.change(colorInput('Body / Fur'), { target: { value: '#010203' } })
    await flush()
    expect(screen.getByRole('alert')).toHaveTextContent('settings down')
    expect(gallerySetColorMap).not.toHaveBeenCalled()
    expect(colorInput('Body / Fur').value.toLowerCase()).toBe('#f9a85f')

    presetsGetColorMap.mockResolvedValue({ '#FCD9B3': '#445566' })
    fireEvent.change(colorInput('Body / Fur'), { target: { value: '#010203' } })
    await flush()
    expect(gallerySetColorMap).toHaveBeenCalledExactlyOnceWith('default-mochi', { '#FCD9B3': '#445566', '#F9A85F': '#010203' })
  })

  it('goes back to the stored colours when a save is refused', async () => {
    presetsGetColorMap.mockResolvedValue({ '#F9A85F': '#445566' })
    gallerySetColorMap.mockImplementation(down)
    await renderPanel()
    fireEvent.click(card('Black'))
    await flush()
    expect(screen.getByRole('alert')).toHaveTextContent('settings down')
    expect(colorInput('Body / Fur').value.toLowerCase()).toBe('#445566')
    expect(card('Black')).toHaveAttribute('aria-pressed', 'false')
  })

  it('keeps a preset whose deletion is refused', async () => {
    presetsLoadCustom.mockResolvedValue([customPreset()])
    presetsSaveCustom.mockImplementation(down)
    await renderPanel()
    fireEvent.click(within(tile('Sunset Kitty')).getByRole('button', { name: 'Delete' }))
    await flush()
    expect(screen.getByRole('alert')).toHaveTextContent('settings down')
    expect(card('Sunset Kitty')).toBeTruthy()
  })
})
