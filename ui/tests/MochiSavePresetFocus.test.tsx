/** Closing the preset name field gives focus back to the button that opened it. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'

import { i18nT } from '../src/host/i18n'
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

const IDLE_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><path fill="#F9A85F" d="M0 0h8v8H0z" /></svg>'
const SAVE_PRESET = i18nT('apps.mochi.color.save_preset')
const CANCEL = i18nT('apps.mochi.editor.cancel')
const NAME = i18nT('apps.mochi.color.prompt_name')

const nextFrame = () => act(async () => { await new Promise(r => setTimeout(r, 0)) })
const nameField = () => screen.queryByPlaceholderText(NAME)
const trigger = () => screen.getByRole('button', { name: SAVE_PRESET })

beforeEach(() => {
  vi.clearAllMocks()
  presetsGetColorMap.mockResolvedValue({})
  presetsLoadCustom.mockResolvedValue([])
  presetsSaveCustom.mockResolvedValue(undefined)
  gallerySetColorMap.mockResolvedValue(undefined)
})

afterEach(cleanup)

async function openField(): Promise<HTMLElement> {
  render(
    <>
      <ColorCustomizerPanel idleSvgContent={IDLE_SVG} />
      <button type="button" data-testid="elsewhere">Elsewhere</button>
    </>,
  )
  await act(async () => { for (let i = 0; i < 5; i += 1) await Promise.resolve() })
  fireEvent.click(trigger())
  const input = screen.getByPlaceholderText(NAME)
  await waitFor(() => expect(input).toHaveFocus())
  return input
}

describe('Mochi Save as Preset field focus', () => {
  it('Enter saves and returns focus to the Save as Preset button', async () => {
    const input = await openField()
    fireEvent.change(input, { target: { value: 'Sunset' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    await waitFor(() => expect(nameField()).toBeNull())
    await waitFor(() => expect(trigger()).toHaveFocus())
    expect(presetsSaveCustom).toHaveBeenCalledTimes(1)
  })

  it('Escape closes and returns focus to the Save as Preset button', async () => {
    const input = await openField()
    fireEvent.change(input, { target: { value: 'Abandoned' } })
    fireEvent.keyDown(input, { key: 'Escape' })
    expect(nameField()).toBeNull()
    await waitFor(() => expect(trigger()).toHaveFocus())
    expect(presetsSaveCustom).not.toHaveBeenCalled()
  })

  it('Enter on an empty name keeps the field open with focus in it', async () => {
    const input = await openField()
    fireEvent.keyDown(input, { key: 'Enter' })
    await nextFrame()
    expect(input).toHaveFocus()
    expect(presetsSaveCustom).not.toHaveBeenCalled()
  })

  it('the confirm button saves and returns focus to the Save as Preset button', async () => {
    const input = await openField()
    fireEvent.change(input, { target: { value: 'Sunset' } })
    const row = input.parentElement as HTMLElement
    const confirm = within(row).getByRole('button', { name: SAVE_PRESET })
    act(() => { confirm.focus() })
    fireEvent.click(confirm)
    await waitFor(() => expect(nameField()).toBeNull())
    await waitFor(() => expect(trigger()).toHaveFocus())
  })

  it('the cancel button closes and returns focus to the Save as Preset button', async () => {
    await openField()
    const cancel = screen.getByRole('button', { name: CANCEL })
    act(() => { cancel.focus() })
    fireEvent.click(cancel)
    expect(nameField()).toBeNull()
    await waitFor(() => expect(trigger()).toHaveFocus())
  })

  it('a save that resolves after the user moved on leaves focus where they put it', async () => {
    let resolve!: () => void
    presetsSaveCustom.mockImplementation(() => new Promise<void>((r) => { resolve = r }))
    const input = await openField()
    fireEvent.change(input, { target: { value: 'Slow Save' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    const elsewhere = screen.getByTestId('elsewhere')
    act(() => { elsewhere.focus() })
    await act(async () => { resolve() })
    await waitFor(() => expect(nameField()).toBeNull())
    await nextFrame()
    expect(elsewhere).toHaveFocus()
  })
})
