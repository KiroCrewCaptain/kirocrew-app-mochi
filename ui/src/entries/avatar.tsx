/**
 * The Avatars window: choose, import, draw and recolour Mochi's appearance.
 */
import { WindowRoot } from '../desktop/WindowRoot'
import { GalleryPanel } from '../GalleryPanel'
import { PanelErrorBoundary } from '../PanelErrorBoundary'

export default function AvatarWindow() {
  return (
    // The built-in window's title, which is the same in every language.
    <WindowRoot title="Choose your companion">
      <PanelErrorBoundary>
        <GalleryPanel />
      </PanelErrorBoundary>
    </WindowRoot>
  )
}
