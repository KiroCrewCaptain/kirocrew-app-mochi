/** One Escape closes only the top layer of a window. */
import { describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'

import { ESCAPE_PRIORITY, useEscapeLayer } from '../src/host/useEscapeLayer'
import { slotLabel } from '../src/i18nKeys'
import { REQUIRED_STATES } from '../src/shared/appearanceTypes'

vi.mock('../src/mochiApi', () => ({ api: {} }))

vi.mock('../src/host/SpriteRenderer', () => ({ SpriteRenderer: () => null }))

const { PackEditor } = await import('../src/PackEditor')

function Below({ log, priority }: { log: string[]; priority: number }) {
  useEscapeLayer(true, () => { log.push('below'); return 'take' }, priority)
  return null
}

async function pressEscape() {
  await act(async () => { fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' }) })
}

describe('mochi windows on the Escape stack', () => {
  it('closes the pack editor slot popover before a layer under it', async () => {
    const log: string[] = []
    render(
      <>
        <Below log={log} priority={ESCAPE_PRIORITY.flyout} />
        <PackEditor onSave={() => {}} onCancel={() => {}} />
      </>,
    )
    const key = REQUIRED_STATES[0]
    const slot = screen.getByRole('button', { name: slotLabel(key) })
    slot.focus()
    fireEvent.click(slot)
    expect(screen.getByRole('menu', { name: slotLabel(key) })).toBeTruthy()

    await pressEscape()
    expect(screen.queryByRole('menu')).toBeNull()
    expect(slot).toHaveFocus()
    expect(log).toEqual([])

    await pressEscape()
    expect(log).toEqual(['below'])
  })
})
