/** The footer joins the missing states the way the language in use does. */
import { render, screen } from '@testing-library/react'
import React from 'react'
import { afterEach, describe, expect, it } from 'vitest'

import { EditorFooter } from '../src/EditorFooter'
import { stubLocale } from './stubs/app-sdk'

const noop = () => {}
afterEach(() => stubLocale('en'))

describe('EditorFooter: the missing-state list follows the locale', () => {
  it.each([
    ['en', 'Missing: x, y, and z'],
    ['de', 'Fehlt: x, y und z'],
    ['zh-CN', '缺少： x、y和z'],
  ])('joins the states the way %s does', (lng, expected) => {
    stubLocale(lng)
    render(<EditorFooter missingStates={['x', 'y', 'z']} canSave={false} onCancel={noop} onSave={noop} />)
    expect(screen.getByText(expected)).toBeTruthy()
  })
})
