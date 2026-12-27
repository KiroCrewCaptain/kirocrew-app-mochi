/**
 * The Settings window: Mochi's name, behaviour, tools, shortcuts and Crew.
 */
import { desktopBridge } from '../desktop/bridge'
import { WindowRoot } from '../desktop/WindowRoot'
import { i18nT } from '../host/i18n'
import { PanelErrorBoundary } from '../PanelErrorBoundary'
import { SettingsPanel } from '../settings/SettingsPanel'

const close = () => desktopBridge()?.close()

export default function SettingsWindow() {
  return (
    <WindowRoot title={() => i18nT('apps.mochi.settingsPanel.title')}>
      {() => (
        <PanelErrorBoundary>
          <SettingsPanel onClose={close} />
        </PanelErrorBoundary>
      )}
    </WindowRoot>
  )
}
