/**
 * Mochi's settings. An edit is held here until Save; closing with one asks first.
 */
import { useCallback, useEffect, useRef, useState, type FC } from 'react'
import {
  Bell,
  Bot,
  Brain,
  Cat,
  Info,
  Keyboard,
  type LucideIcon,
  MonitorSmartphone,
  Moon,
  Palette,
  PawPrint,
  Plug,
  Settings,
  X,
  Zap,
} from 'lucide-react'
import {
  getBgUsage,
  getModels,
  getSettings,
  getStats,
  type BgUsage,
  type CompanionStats,
  type MochiSettings,
  type ModelRow,
} from '../api'
import { desktopBridge, onCloseRequest } from '../desktop/bridge'
import { i18nT } from '../host/i18n'
import { CrewsList } from './CrewsList'
import { Alert, Field, OptionList, Section, SelectField, Toggle } from './fields'
import { McpSection } from './McpSection'
import { MemoriesSection } from './MemoriesSection'
import { canChooseCrew, changedSettings, chooseCrew, listCrews, saveSettings } from './settingsApi'
import { ShortcutsSection } from './ShortcutsSection'

type SectionId =
  | 'general' | 'memories' | 'appearance' | 'behavior' | 'notifications'
  | 'background' | 'model' | 'mcp' | 'shortcuts' | 'instances' | 'about'

const SECTIONS: { id: SectionId; Icon: LucideIcon; labelKey: string }[] = [
  { id: 'general', Icon: Settings, labelKey: 'apps.mochi.settingsPanel.general' },
  { id: 'memories', Icon: Brain, labelKey: 'apps.mochi.stats.title' },
  { id: 'appearance', Icon: Palette, labelKey: 'apps.mochi.settingsPanel.appearance' },
  { id: 'behavior', Icon: PawPrint, labelKey: 'apps.mochi.settingsPanel.behavior' },
  { id: 'notifications', Icon: Bell, labelKey: 'apps.mochi.settingsPanel.notifications' },
  { id: 'background', Icon: Zap, labelKey: 'apps.mochi.settingsPanel.bg_activity' },
  { id: 'model', Icon: Bot, labelKey: 'apps.mochi.settingsPanel.model' },
  { id: 'mcp', Icon: Plug, labelKey: 'apps.mochi.settingsPanel.mcp_title' },
  { id: 'shortcuts', Icon: Keyboard, labelKey: 'apps.mochi.settingsPanel.shortcuts' },
  { id: 'instances', Icon: MonitorSmartphone, labelKey: 'apps.mochi.settingsPanel.instances' },
  { id: 'about', Icon: Info, labelKey: 'apps.mochi.settingsPanel.about' },
]

/** The dashboard's languages, each under its own name, in the dashboard's order. */
const LANGUAGES = [
  ['en', 'English'], ['zh-CN', '简体中文'], ['hi', 'हिन्दी'], ['es', 'Español'], ['fr', 'Français'],
  ['bn', 'বাংলা'], ['pt', 'Português'], ['ru', 'Русский'], ['de', 'Deutsch'], ['ja', '日本語'],
  ['tr', 'Türkçe'], ['ko', '한국어'], ['it', 'Italiano'],
].map(([value, label]) => ({ value, label }))

const AUTHOR = 'buluoray'

interface SectionProps {
  config: MochiSettings
  edit: (patch: Partial<MochiSettings>) => void
}

export const SettingsPanel: FC<{ onClose: () => void }> = ({ onClose }) => {
  const [original, setOriginal] = useState<MochiSettings | null>(null)
  const [config, setConfig] = useState<MochiSettings | null>(null)
  const [loadError, setLoadError] = useState<Error | null>(null)
  const [stats, setStats] = useState<CompanionStats | null>(null)
  const [active, setActive] = useState<SectionId>('general')
  // Empty until the desktop app has said which Crew is chosen.
  const [savedCrew, setSavedCrew] = useState('')
  const [crew, setCrew] = useState('')
  const [crewWaiting, setCrewWaiting] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [asking, setAsking] = useState(false)

  const patch = original && config ? changedSettings(original, config) : {}
  const isDirty = Object.keys(patch).length > 0 || crew !== savedCrew

  /** The form as it is now, for a save that began on an earlier one. */
  const latest = useRef({ config, crew })
  latest.current = { config, crew }

  const handleClose = useCallback(() => {
    if (isDirty) setAsking(true)
    else onClose()
  }, [isDirty, onClose])

  useEffect(() => onCloseRequest(handleClose), [handleClose])

  useEffect(() => {
    let alive = true
    getSettings().then(
      (stored) => {
        if (!alive) return
        setOriginal(stored)
        setConfig(stored)
      },
      (err: unknown) => { if (alive) setLoadError(err instanceof Error ? err : new Error(String(err))) },
    )
    void listCrews().then((view) => {
      if (!alive || !view) return
      setSavedCrew(view.chosen)
      setCrew((picked) => picked || view.chosen)
    })
    return () => { alive = false }
  }, [])

  // The counts move while the window is open.
  useEffect(() => {
    let alive = true
    const load = () => { getStats().then((s) => { if (alive) setStats(s) }, () => {}) }
    load()
    window.addEventListener('focus', load)
    return () => {
      alive = false
      window.removeEventListener('focus', load)
    }
  }, [])

  // The window's error screen, which offers to load again. A form of defaults
  // here would save them over the settings that could not be read.
  if (loadError) throw loadError
  if (!config || !original) return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', background: 'var(--bg)' }}>
      <div style={{
        width: 24, height: 24, border: '2.5px solid var(--border)', borderTopColor: 'var(--accent)',
        borderRadius: '50%', animation: 'spin 0.8s linear infinite',
      }} />
    </div>
  )

  const edit = (change: Partial<MochiSettings>) => setConfig((prev) => prev && { ...prev, ...change })

  const handleSave = async () => {
    setSaveError(null)
    setCrewWaiting(false)
    // What was typed since is not saved: the window stays open for it.
    const editedSince = () => {
      const now = latest.current
      return now.crew !== crew || (now.config !== null && Object.keys(changedSettings(config, now.config)).length > 0)
    }
    if (Object.keys(patch).length > 0) {
      try {
        await saveSettings(patch)
      } catch (err) {
        setSaveError(err instanceof Error ? err.message : String(err))
        return
      }
      setOriginal(config)
      if (editedSince()) return
    }
    // Last: when the windows move to the Crew, the desktop app closes this one.
    if (crew !== savedCrew) {
      const result = await chooseCrew(crew)
      if (result === 'failed') {
        setSaveError('')
        return
      }
      setSavedCrew(crew)
      if (result === 'waiting') {
        setCrewWaiting(true)
        setActive('instances')
        return
      }
    }
    if (!editedSince()) onClose()
  }

  const handleDiscard = () => {
    setConfig(original)
    setCrew(savedCrew)
    onClose()
  }

  const name = config.petName || 'Mochi'
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', height: '100%',
      color: 'var(--text)', background: 'var(--bg)', position: 'relative',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', padding: '12px 16px', borderBottom: '1px solid var(--border)', flexShrink: 0 }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 15, fontWeight: 600 }}><Settings size={15} /> {i18nT('apps.mochi.settingsPanel.title')}</span>
        <button onClick={handleClose} aria-label={i18nT('apps.mochi.watchPanel.close')} style={{
          marginLeft: 'auto', background: 'none', border: 'none', color: 'var(--text-muted)',
          cursor: 'pointer', fontSize: 16, display: 'flex', alignItems: 'center',
        }}><X size={16} /></button>
      </div>

      <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
        <nav style={{
          width: 148, flexShrink: 0, overflowY: 'auto', padding: '8px 6px',
          borderRight: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 2,
        }}>
          {SECTIONS.map(({ id, Icon, labelKey }) => {
            const on = active === id
            return (
              <button key={id} onClick={() => setActive(id)} aria-current={on ? 'page' : undefined} style={{
                display: 'flex', alignItems: 'center', gap: 7, textAlign: 'left',
                padding: '6px 8px', borderRadius: 6, fontSize: 12, cursor: 'pointer',
                border: `1px solid ${on ? 'var(--accent)' : 'transparent'}`,
                background: on ? 'var(--accent-glow)' : 'transparent',
                color: on ? 'var(--text)' : 'var(--text-muted)',
                fontWeight: on ? 600 : 400, transition: 'background 120ms ease',
              }}>
                <Icon size={13} strokeWidth={2} aria-hidden style={{ flexShrink: 0 }} />
                <span style={{ lineHeight: 1.25 }}>{i18nT(labelKey)}</span>
              </button>
            )
          })}
        </nav>

        <div style={{ flex: 1, minWidth: 280, overflow: 'auto', padding: 16 }}>
          {active === 'general' && (
            <Section title={i18nT('apps.mochi.settingsPanel.general')}>
              <Field label={i18nT('apps.mochi.settingsPanel.pet_name')} desc={i18nT('apps.mochi.settingsPanel.pet_name_desc')}
                value={config.petName} onChange={(petName) => edit({ petName })} />
              <SelectField label={i18nT('apps.mochi.settingsPanel.language')} desc={i18nT('apps.mochi.settingsPanel.language_desc', { name })}
                value={config.language}
                options={[{ value: '', label: i18nT('apps.mochi.settingsPanel.language_auto') }, ...LANGUAGES]}
                onChange={(language) => edit({ language })} />
            </Section>
          )}
          {active === 'memories' && <MemoriesSection stats={stats} petName={config.petName} />}
          {active === 'appearance' && (
            <Section title={i18nT('apps.mochi.settingsPanel.appearance')}>
              <button onClick={() => desktopBridge()?.open('avatar')} style={{
                width: '100%', padding: '6px 0', borderRadius: 6, fontSize: 12, cursor: 'pointer',
                border: '1px solid var(--border)', background: 'var(--bg-input)', color: 'var(--text)',
              }}>{i18nT('apps.mochi.settingsPanel.gallery')}</button>
            </Section>
          )}
          {active === 'behavior' && (
            <Section title={i18nT('apps.mochi.settingsPanel.behavior')}>
              <OptionList value={config.mode} onChange={(mode) => edit({ mode })} options={[
                { value: 'active', Icon: Zap, label: i18nT('apps.mochi.settingsPanel.mode_active'), desc: i18nT('apps.mochi.settingsPanel.mode_active_desc') },
                { value: 'normal', Icon: Cat, label: i18nT('apps.mochi.settingsPanel.mode_normal'), desc: i18nT('apps.mochi.settingsPanel.mode_normal_desc') },
                { value: 'quiet', Icon: Moon, label: i18nT('apps.mochi.settingsPanel.mode_quiet'), desc: i18nT('apps.mochi.settingsPanel.mode_quiet_desc') },
              ]} />
            </Section>
          )}
          {active === 'notifications' && (
            <Section title={i18nT('apps.mochi.settingsPanel.notifications')}>
              <Toggle label={i18nT('apps.mochi.settingsPanel.silent_subagents')} desc={i18nT('apps.mochi.settingsPanel.silent_subagents_desc')}
                value={config.silentSubagents} onChange={(silentSubagents) => edit({ silentSubagents })} />
              <Toggle label={i18nT('apps.mochi.settingsPanel.chat_always_on_top')} desc={i18nT('apps.mochi.settingsPanel.chat_always_on_top_desc')}
                value={config.chatAlwaysOnTop} onChange={(chatAlwaysOnTop) => edit({ chatAlwaysOnTop })} />
            </Section>
          )}
          {active === 'background' && <BackgroundSection config={config} edit={edit} />}
          {active === 'model' && <ModelSection config={config} edit={edit} />}
          {active === 'mcp' && <McpSection config={config} edit={edit} />}
          {active === 'shortcuts' && <ShortcutsSection />}
          {active === 'instances' && (
            <Section title={i18nT('apps.mochi.settingsPanel.instances')}>
              {canChooseCrew() ? (<>
                {crewWaiting && <Alert>{i18nT('apps.mochi.instances.switch_failed')}</Alert>}
                <CrewsList value={crew} onChange={setCrew} />
              </>) : (
                <div style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.6 }}>
                  {i18nT('apps.mochi.instances.desktop_only')}
                </div>
              )}
            </Section>
          )}
          {active === 'about' && <AboutSection name={name} />}
        </div>
      </div>

      <div style={{ flexShrink: 0, padding: '10px 16px', borderTop: '1px solid var(--border)', background: 'var(--bg)' }}>
        {saveError !== null && <Alert>{i18nT('apps.mochi.errors.save')}<div>{saveError}</div></Alert>}
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={() => void handleSave()} disabled={!isDirty} style={{
            flex: 1, padding: '8px 0', borderRadius: 8, border: 'none',
            background: isDirty ? 'var(--accent)' : 'var(--bg-input)', color: isDirty ? 'var(--accent-text)' : 'var(--text-muted)',
            fontSize: 12, fontWeight: 600, cursor: isDirty ? 'pointer' : 'default', opacity: isDirty ? 1 : 0.5,
          }}>{i18nT('apps.mochi.settingsPanel.save')}</button>
          <button onClick={handleClose} style={{
            flex: 1, padding: '8px 0', borderRadius: 8, border: '1px solid var(--border)', background: 'transparent',
            color: 'var(--text)', fontSize: 12, cursor: 'pointer',
          }}>{i18nT('apps.mochi.settingsPanel.cancel')}</button>
        </div>
      </div>

      {asking && (
        <UnsavedDialog
          onDiscard={() => { setAsking(false); handleDiscard() }}
          onSave={() => { setAsking(false); void handleSave() }} />
      )}
    </div>
  )
}

const UnsavedDialog: FC<{ onDiscard: () => void; onSave: () => void }> = ({ onDiscard, onSave }) => (
  <div style={{
    position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,0.5)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
  }}>
    <div style={{
      background: 'var(--bg)', borderRadius: 10, padding: '16px 20px', width: 260,
      border: '1px solid var(--border)', boxShadow: '0 8px 24px rgba(0,0,0,0.3)',
    }}>
      <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)', marginBottom: 8 }}>{i18nT('apps.mochi.settingsPanel.unsaved_title')}</div>
      <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 16, lineHeight: 1.4 }}>
        {i18nT('apps.mochi.settingsPanel.unsaved_desc')}
      </div>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button onClick={onDiscard} style={{
          background: 'transparent', border: '1px solid var(--border)', borderRadius: 6,
          padding: '5px 12px', color: 'var(--text)', fontSize: 12, cursor: 'pointer',
        }}>{i18nT('apps.mochi.settingsPanel.discard')}</button>
        <button onClick={onSave} style={{
          background: 'var(--accent)', border: 'none', borderRadius: 6,
          padding: '5px 12px', color: 'var(--accent-text)', fontSize: 12, fontWeight: 600, cursor: 'pointer',
        }}>{i18nT('apps.mochi.settingsPanel.save')}</button>
      </div>
    </div>
  </div>
)

const AboutSection: FC<{ name: string }> = ({ name }) => {
  const open = () => desktopBridge()?.openExternal?.(`https://github.com/${AUTHOR}`)
  return (
    <Section title={i18nT('apps.mochi.settingsPanel.about')}>
      <div style={{ fontSize: 12, color: 'var(--text)', marginBottom: 6 }}>
        {i18nT('apps.mochi.settingsPanel.about_blurb', { name })}
      </div>
      <div style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.7 }}>
        {i18nT('apps.mochi.settingsPanel.about_author')}:{' '}
        <span role="link" tabIndex={0} onClick={open} onKeyDown={(e) => { if (e.key === 'Enter') open() }}
          style={{ color: 'var(--accent)', cursor: 'pointer' }}
          onMouseEnter={(e) => { e.currentTarget.style.textDecoration = 'underline' }}
          onMouseLeave={(e) => { e.currentTarget.style.textDecoration = 'none' }}
        >{AUTHOR}</span>
      </div>
    </Section>
  )
}

const BackgroundSection: FC<SectionProps> = ({ config, edit }) => {
  const [usage, setUsage] = useState<BgUsage | null>(null)
  useEffect(() => {
    let alive = true
    const load = () => { getBgUsage().then((body) => { if (alive) setUsage(body.usage) }, () => {}) }
    load()
    window.addEventListener('focus', load)
    return () => {
      alive = false
      window.removeEventListener('focus', load)
    }
  }, [])
  return (
    <Section title={i18nT('apps.mochi.settingsPanel.bg_activity')}>
      <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 6 }}>
        {i18nT('apps.mochi.settingsPanel.bg_activity_desc', { name: config.petName || 'Mochi' })}
      </div>
      <div style={{ marginBottom: 8 }}>
        <OptionList value={config.activityTier} onChange={(activityTier) => edit({ activityTier })} options={[
          { value: 'economy', label: i18nT('apps.mochi.settingsPanel.tier_economy'), desc: i18nT('apps.mochi.settingsPanel.tier_economy_desc') },
          { value: 'balanced', label: i18nT('apps.mochi.settingsPanel.tier_balanced'), desc: i18nT('apps.mochi.settingsPanel.tier_balanced_desc') },
          { value: 'active', label: i18nT('apps.mochi.settingsPanel.tier_active'), desc: i18nT('apps.mochi.settingsPanel.tier_active_desc') },
          { value: 'unlimited', label: i18nT('apps.mochi.settingsPanel.tier_unlimited'), desc: i18nT('apps.mochi.settingsPanel.tier_unlimited_desc') },
        ]} />
      </div>
      {usage && (
        <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>
          {i18nT('apps.mochi.settingsPanel.bg_usage', { hour: usage.runsThisHour, day: usage.runsToday, week: usage.runs7d })}
        </div>
      )}
    </Section>
  )
}

const ModelSection: FC<SectionProps> = ({ config, edit }) => {
  const [models, setModels] = useState<ModelRow[]>([])
  useEffect(() => {
    let alive = true
    getModels().then((rows) => { if (alive) setModels(rows) }, () => {})
    return () => { alive = false }
  }, [])
  const listed = models.map((m) => ({ value: m.model_id || m.model_name, label: m.model_name }))
  // The model that is set stays an option when the list lacks it or could not be
  // read. Without one the picker would show the default.
  if (config.bgModel && !listed.some((m) => m.value === config.bgModel)) {
    listed.push({ value: config.bgModel, label: config.bgModel })
  }
  return (
    <Section title={i18nT('apps.mochi.settingsPanel.model')}>
      <SelectField label={i18nT('apps.mochi.settingsPanel.bg_model')} desc={i18nT('apps.mochi.settingsPanel.bg_model_desc')}
        value={config.bgModel}
        options={[{ value: '', label: i18nT('apps.mochi.settingsPanel.bg_model_default') }, ...listed]}
        onChange={(bgModel) => edit({ bgModel })} />
    </Section>
  )
}
