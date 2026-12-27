/**
 * The pet's window: a transparent copy over each display, one of which has the pet.
 */
import { Component, type ReactNode } from 'react'
import { useChatState } from '../chatState'
import type { DesktopWindowBridge } from '../desktop/types'
import { OverlayRoot } from '../desktop/WindowRoot'
import { PetWidget } from '../pet/PetWidget'
import { useActive, useFirstChat, useHidden, usePresence, useTurnReport } from '../pet/useOverlay'

const RETRY_MS = 10_000

/** An error card over the desktop would be worse than a pet that is gone for a moment. */
class PetErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  private timer: ReturnType<typeof setTimeout> | undefined

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true }
  }

  componentDidCatch(error: unknown): void {
    console.error('[mochi-pet] could not be drawn, trying again shortly:', error)
    this.timer = setTimeout(() => this.setState({ failed: false }), RETRY_MS)
  }

  componentWillUnmount(): void {
    clearTimeout(this.timer)
  }

  render(): ReactNode {
    return this.state.failed ? null : this.props.children
  }
}

function PetHost({ bridge }: { bridge: DesktopWindowBridge }) {
  const { active, arrival } = useActive(bridge)
  const { hidden, toggle, toggleChat } = useHidden(bridge)
  const chat = useChatState()
  usePresence(active, !hidden)
  useFirstChat(bridge, active)
  useTurnReport(bridge, active, chat)
  return (
    <PetErrorBoundary>
      <PetWidget bridge={bridge} chat={chat} active={active} arrival={arrival} hidden={hidden} onHide={toggle} onChat={toggleChat} />
    </PetErrorBoundary>
  )
}

export default function PetWindow() {
  return <OverlayRoot>{(bridge) => <PetHost bridge={bridge} />}</OverlayRoot>
}
