/**
 * What the Kiro Crew desktop app gives a window it hosts for this app, as
 * `window.kirocrewDesktopWindow` (App Kit `manifest-reference.md`, "Desktop
 * windows"). Calls above level 1 are optional: check for one before using it.
 */

export interface DesktopWindowBox { x: number; y: number; width: number; height: number }

export interface DesktopShortcut {
  id: string
  window: string
  defaultAccelerator: string
  accelerator: string
  custom: boolean
  registered: boolean
}

export interface DesktopGateways {
  state: 'ready' | 'inactive' | 'disabled' | 'error'
  gateways: { id: string; name: string; state: string; connected: boolean; appEnabled: boolean | null }[]
  chosen: string
  showing: string
}

export interface DesktopWindowBridge {
  level: number
  app: string
  window: string
  kind: string
  ready(): void
  close(windowId?: string): void
  open(windowId: string, options?: { anchor?: DesktopWindowBox }): void
  setHitRegions(regions: DesktopWindowBox[]): void
  setFocusable(focusable: boolean): void
  onShortcut(cb: (id: string) => void): () => void
  // Level 2.
  closeAll?(): void
  send?(windowId: string, message: unknown): void
  broadcast?(message: unknown): void
  onMessage?(cb: (fromWindowId: string, message: unknown) => void): () => void
  onWindowChange?(cb: (windowId: string, open: boolean) => void): () => void
  onPlaced?(cb: (placement: { side: 'left' | 'right' }) => void): () => void
  onActive?(cb: (state: { active: boolean; x?: number; y?: number; dragging?: boolean }) => void): () => void
  beginDrag?(drag: { offsetX: number; offsetY: number; width: number; height: number }): void
  endDrag?(): void
  onDrag?(cb: (phase: 'start' | 'move' | 'end', x?: number, y?: number) => void): () => void
  showSession?(slotKey: string): Promise<boolean>
  openExternal?(url: string): void
  capabilities?: readonly string[]
  revealFile?(path: string): void
  openImage?(path: string): Promise<boolean>
  listGateways?(): Promise<DesktopGateways | null>
  chooseGateway?(id: string): Promise<{ ok: boolean; chosen?: string; showing?: string | null }>
  // Level 3.
  shortcuts?(): Promise<DesktopShortcut[] | null>
  setShortcut?(id: string, accelerator: string | null): Promise<{
    ok: boolean
    reason?: 'undeclared' | 'refused' | 'not-pressed' | 'in-use' | 'unavailable'
    shortcuts?: DesktopShortcut[]
  }>
}
