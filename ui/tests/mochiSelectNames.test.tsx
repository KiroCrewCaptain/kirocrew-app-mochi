/** Each row picker of the sprite importer is named by its caption. */
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

import { stateLabel } from '../src/i18nKeys'
import { REQUIRED_STATES, OPTIONAL_STATES } from '../src/shared/appearanceTypes'

vi.mock('../src/mochiApi', () => ({
  api: {
    galleryGetPackDetail: async () => ({
      sprite: { frameWidth: 32, frameHeight: 32, fps: 8 },
      animations: { idle: { content: 'data:image/png;base64,AAAA', format: 'png' } },
    }),
  },
}))

vi.mock('../src/host/SpriteRenderer', () => ({ SpriteRenderer: () => null }))

const { SpriteImporter } = await import('../src/SpriteImporter')

describe('Mochi drop-downs are named by their captions', () => {
  it('Sprite importer: each row picker is named by its slot caption', async () => {
    render(
      <SpriteImporter
        existingPack={{ id: 'p1', name: 'Pack', author: '', description: '' } as never}
        onDone={() => {}}
        onCancel={() => {}}
      />,
    )
    const required = REQUIRED_STATES[0]
    expect(
      await screen.findByRole('combobox', { name: `${stateLabel(required)} *` }),
    ).toBeTruthy()
    const optional = OPTIONAL_STATES[0]
    expect(screen.getByRole('combobox', { name: stateLabel(optional) })).toBeTruthy()
  })
})
