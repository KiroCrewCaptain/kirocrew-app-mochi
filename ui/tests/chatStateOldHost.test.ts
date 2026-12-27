/** A Kiro Crew that cannot say what the chat does: the windows work without it. */
import { expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useChatState } from '../src/chatState'

vi.mock('@kirocrew/app-sdk', async (original) => {
  const { useChatActivity: _newer, ...older } = await original<typeof import('./stubs/app-sdk')>()
  return older
})

it('reads the chat as idle', () => {
  expect(renderHook(() => useChatState()).result.current).toBe('idle')
})
