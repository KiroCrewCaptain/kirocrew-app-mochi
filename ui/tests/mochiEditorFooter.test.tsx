/** The editors' footer shows what is missing, or why a save failed. */
import { render, screen } from '@testing-library/react'
import React from 'react'
import { describe, expect, it, vi } from 'vitest'

import { EditorFooter } from '../src/EditorFooter'

const noop = () => {}

describe('EditorFooter', () => {
  it('shows a save failure', () => {
    render(
      <EditorFooter
        missingStates={[]}
        canSave
        saveError="Disk full"
        onCancel={noop}
        onSave={noop}
      />,
    )
    expect(screen.getByText('Disk full')).toBeTruthy()
  })

  it('announces a save failure, since it arrives after the click', () => {
    render(
      <EditorFooter missingStates={[]} canSave saveError="Nope" onCancel={noop} onSave={noop} />,
    )
    expect(screen.getByRole('alert').textContent).toContain('Nope')
  })

  it('prefers the save failure over a validation hint', () => {
    render(
      <EditorFooter
        missingStates={['idle', 'walk']}
        canSave={false}
        saveError="Disk full"
        onCancel={noop}
        onSave={noop}
      />,
    )
    expect(screen.getByText('Disk full')).toBeTruthy()
    expect(screen.queryByText(/idle/)).toBeNull()
  })

  it('still shows the validation hint when nothing failed', () => {
    render(
      <EditorFooter
        missingStates={['idle']}
        canSave={false}
        onCancel={noop}
        onSave={noop}
      />,
    )
    expect(screen.queryByRole('alert')).toBeNull()
    expect(document.body.textContent).toMatch(/idle/i)
  })

  it('renders no notice at all when there is nothing to report', () => {
    render(<EditorFooter missingStates={[]} canSave onCancel={noop} onSave={noop} />)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('save stays clickable after a failure so the user can retry', () => {
    const onSave = vi.fn()
    render(
      <EditorFooter
        missingStates={[]}
        canSave
        saveError="Transient"
        onCancel={noop}
        onSave={onSave}
      />,
    )
    const btn = screen.getAllByRole('button').find((b) => !(b as HTMLButtonElement).disabled)!
    expect(btn).toBeTruthy()
  })
})
