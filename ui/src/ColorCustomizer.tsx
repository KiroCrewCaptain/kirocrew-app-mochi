/**
 * The cat's colours: ready-made and saved presets, and a picker for each part.
 */
import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Check, X } from 'lucide-react'
import { extractSvgColors, applySvgColorMap, type ColorMap } from './shared/colorCustomizer'
import { PresetRegistry, extractSwatches, type CatPreset } from './shared/catPresets'
import { BUILT_IN_CAT_PRESETS, presetDisplayName } from './shared/builtInCatPresets'
import { toDataUri } from './animationResolver'
import { api } from './mochiApi'
import { i18nT } from './host/i18n'
import { useImeGuard } from '@kirocrew/app-sdk'

/** The body part each of the cat's colours paints. */
const BODY_PART_KEYS: Record<string, string> = {
  '#F9A85F': 'apps.mochi.color.body_fur',
  '#F18D50': 'apps.mochi.color.ears_shadow',
  '#EB8849': 'apps.mochi.color.chin_legs',
  '#E98649': 'apps.mochi.color.belly',
  '#FCD9B3': 'apps.mochi.color.tummy_paws',
  '#F49681': 'apps.mochi.color.inner_ear',
  '#F5E6CB': 'apps.mochi.color.paws',
  '#522210': 'apps.mochi.color.outlines',
  '#522214': 'apps.mochi.color.body_outline',
  '#391F19': 'apps.mochi.color.shadows',
}

const CS = {
  root: { marginTop: 16 },
  // Stays in view while the sheet around it is scrolled.
  error: {
    position: 'sticky' as const, top: 0, zIndex: 1, padding: '10px 14px', borderRadius: 8, fontSize: 12,
    background: 'var(--bg-elevated)', border: '1px solid rgba(239,83,80,0.3)', color: 'var(--danger)',
  },
  section: { fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase' as const, letterSpacing: 1, marginBottom: 8, marginTop: 12 },
  presetGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(90px, 1fr))', gap: 8, marginBottom: 12 },
  presetCard: (active: boolean) => ({
    borderRadius: 8, textAlign: 'center' as const,
    border: active ? '2px solid var(--accent)' : '1px solid var(--border)',
    background: active ? 'var(--accent-glow)' : 'var(--bg-input)',
    transition: 'border-color 150ms',
  }),
  presetSelect: (hasDelete: boolean) => ({
    display: 'block', width: '100%', padding: hasDelete ? '6px 6px 0' : 6,
    border: 'none', borderRadius: 7, background: 'none', color: 'inherit',
    font: 'inherit', textAlign: 'center' as const, cursor: 'pointer',
  }),
  presetThumb: { width: 56, height: 56, objectFit: 'contain' as const, borderRadius: 6, margin: '0 auto 4px' },
  presetName: { fontSize: 10, fontWeight: 500, lineHeight: 1.3 },
  btnRow: { display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' as const },
  btn: { padding: '6px 14px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-input)', color: 'var(--text)', cursor: 'pointer', fontSize: 12 },
  deleteBtn: { background: 'none', border: 'none', borderRadius: 4, color: 'var(--danger)', cursor: 'pointer', fontSize: 10, marginTop: 2, position: 'relative' as const },
} as const

function PresetCard({ preset, active, svgContent, onClick, onDelete, deleteLabel }: {
  preset: CatPreset; active: boolean; svgContent: string
  onClick: () => void; onDelete?: () => void; deleteLabel: string
}) {
  const previewUri = useMemo(() => {
    const cm = preset.colorMap
    if (!cm || Object.keys(cm).length === 0) return toDataUri(svgContent)
    return toDataUri(applySvgColorMap(svgContent, cm))
  }, [preset.colorMap, svgContent])

  const displayName = presetDisplayName(preset)

  return (
    <div style={{ ...CS.presetCard(active), paddingBottom: onDelete ? 6 : 0, position: 'relative' }}>
      <button type="button" aria-pressed={active} style={CS.presetSelect(!!onDelete)} onClick={onClick}>
        <img src={previewUri} alt="" style={CS.presetThumb} draggable={false} />
        <span style={{ ...CS.presetName, display: 'block' }}>{displayName}</span>
        {/* A click anywhere on the tile applies the preset; Delete lies above this. */}
        <span aria-hidden="true" style={{ position: 'absolute', inset: 0 }} />
      </button>
      {onDelete && (
        <button type="button" style={CS.deleteBtn} onClick={onDelete}>{deleteLabel}</button>
      )}
    </div>
  )
}

/** Every colour faded except one, to show the part it paints. */
function buildHighlightMap(allColors: string[], highlightSrc: string, targetColor: string): ColorMap {
  const faded = '#FAFAFA'
  const fadedDark = '#ECECEC'
  const darkColors = new Set(['#522210', '#522214', '#391F19'])
  const map: ColorMap = {}
  for (const c of allColors) {
    map[c] = c === highlightSrc ? targetColor : (darkColors.has(c) ? fadedDark : faded)
  }
  return map
}

function ColorEditorCard({ sourceColor, targetColor, bodyPart, svgContent, allColors, onChange }: {
  sourceColor: string; targetColor: string; bodyPart: string; svgContent: string
  allColors: string[]; onChange: (color: string) => void
}) {
  const highlightUri = useMemo(() => {
    return toDataUri(applySvgColorMap(svgContent, buildHighlightMap(allColors, sourceColor, targetColor)))
  }, [sourceColor, targetColor, svgContent, allColors])

  const swatchId = useId()
  const labelId = `${swatchId}-label`

  return (
    <div style={{ padding: 6, borderRadius: 8, textAlign: 'center' as const, border: '1px solid var(--border)', background: 'var(--bg-input)' }}>
      <img src={highlightUri} alt="" style={CS.presetThumb} draggable={false} />
      <label id={labelId} htmlFor={swatchId} style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 4, display: 'block' }}>{bodyPart}</label>
      <input id={swatchId} aria-labelledby={labelId} type="color" value={targetColor} onChange={e => onChange(e.target.value)}
        style={{ width: 36, height: 20, border: 'none', padding: 0, cursor: 'pointer', borderRadius: 4 }} />
    </div>
  )
}

interface Props { idleSvgContent: string }

export const ColorCustomizerPanel: React.FC<Props> = ({ idleSvgContent }) => {
  const ime = useImeGuard()
  const [colorMap, setColorMap] = useState<ColorMap>({})
  const [registry, setRegistry] = useState<PresetRegistry>(() => new PresetRegistry(BUILT_IN_CAT_PRESETS))
  const [activePresetId, setActivePresetId] = useState<string | null>(null)
  const [showSaveForm, setShowSaveForm] = useState(false)
  // Closing the name field removes what had focus, so focus goes back to this button.
  const saveTriggerRef = useRef<HTMLButtonElement | null>(null)
  const restoreSaveFocusRef = useRef(false)
  const closeSaveForm = useCallback(() => {
    restoreSaveFocusRef.current = true
    setShowSaveForm(false)
  }, [])
  useLayoutEffect(() => {
    if (showSaveForm || !restoreSaveFocusRef.current) return
    restoreSaveFocusRef.current = false
    // Unless the person has already moved on to another control.
    const at = document.activeElement
    if (at === null || at === document.body) saveTriggerRef.current?.focus({ preventScroll: true })
  }, [showSaveForm])
  const [saveNameInput, setSaveNameInput] = useState('')
  const sourceColors = useMemo(() => extractSvgColors(idleSvgContent), [idleSvgContent])

  const [error, setError] = useState<string | null>(null)
  const report = (err: unknown) => setError((err instanceof Error ? err.message : '') || i18nT('apps.mochi.errors.save'))

  // The stored colours and presets, `null` until they are read. A save starts from
  // them, so it reads them first when the read on opening failed.
  const stored = useRef<{ map: ColorMap | null; presets: CatPreset[] | null }>({ map: null, presets: null })
  const readMap = useCallback(async () => {
    const map = (await api?.presetsGetColorMap?.('default-mochi')) ?? {}
    if (stored.current.map === null) {
      stored.current.map = map
      setColorMap(map)
    }
    return stored.current.map
  }, [])
  const readPresets = useCallback(async () => {
    const presets = (await api?.presetsLoadCustom?.()) ?? []
    if (stored.current.presets === null) {
      stored.current.presets = presets
      setRegistry(new PresetRegistry(BUILT_IN_CAT_PRESETS, presets))
    }
    return stored.current.presets
  }, [])

  useEffect(() => {
    readMap().catch(() => {})
    readPresets().catch(() => {})
  }, [readMap, readPresets])

  const saveMap = useCallback(async (change: (map: ColorMap) => ColorMap, presetId: string | null) => {
    setError(null)
    try {
      const before = stored.current.map ?? await readMap()
      const next = change(before)
      stored.current.map = next
      setColorMap(next)
      setActivePresetId(presetId)
      try {
        await api?.gallerySetColorMap?.('default-mochi', next)
      } catch (err) {
        // Show what is stored, unless a later change is on its way.
        if (stored.current.map === next) {
          stored.current.map = before
          setColorMap(before)
          setActivePresetId(null)
        }
        throw err
      }
    } catch (err) {
      report(err)
    }
  }, [readMap])

  const savePresets = useCallback(async (change: (registry: PresetRegistry) => void): Promise<boolean> => {
    setError(null)
    try {
      const next = new PresetRegistry(BUILT_IN_CAT_PRESETS, stored.current.presets ?? await readPresets())
      change(next)
      const presets = next.getCustomPresets()
      await api?.presetsSaveCustom?.(presets)
      stored.current.presets = presets
      setRegistry(next)
      return true
    } catch (err) {
      report(err)
      return false
    }
  }, [readPresets])

  const applyPreset = (preset: CatPreset) => saveMap(() => preset.colorMap, preset.id)
  const handleColorChange = (sourceColor: string, targetColor: string) =>
    saveMap(map => ({ ...map, [sourceColor]: targetColor }), null)
  const handleReset = () => saveMap(() => ({}), null)

  const handleSaveAsPreset = async () => {
    const name = saveNameInput.trim()
    if (!name) return
    const swatches = extractSwatches(colorMap)
    if (swatches.length < 2) swatches.push(...Object.values(colorMap).slice(0, 2 - swatches.length))
    if (!await savePresets(next => { next.addCustomPreset({ name, description: '', colorMap, swatches }) })) return
    setSaveNameInput('')
    closeSaveForm()
  }

  const handleDeletePreset = async (id: string) => {
    if (!await savePresets(next => { next.removeCustomPreset(id) })) return
    setActivePresetId(active => (active === id ? null : active))
  }

  return (
    <div style={CS.root}>
      {error && <div role="alert" style={CS.error}>{error}</div>}
      <div style={CS.section}>{i18nT('apps.mochi.color.presets')}</div>
      <div style={CS.presetGrid}>
        {registry.getAllPresets().map(p => (
          <PresetCard key={p.id} preset={p} active={activePresetId === p.id}
            svgContent={idleSvgContent} onClick={() => applyPreset(p)}
            onDelete={!p.builtIn ? () => handleDeletePreset(p.id) : undefined}
            deleteLabel={i18nT('apps.mochi.color.delete')} />
        ))}
      </div>

      <div style={CS.section}>{i18nT('apps.mochi.color.manual')}</div>
      <div style={CS.presetGrid}>
        <div style={{ padding: 6, borderRadius: 8, textAlign: 'center' as const, border: '2px solid var(--accent)', background: 'var(--accent-glow)' }}>
          <img src={Object.keys(colorMap).length > 0 ? toDataUri(applySvgColorMap(idleSvgContent, colorMap)) : toDataUri(idleSvgContent)}
            alt={i18nT('apps.mochi.color.final')} style={CS.presetThumb} draggable={false} />
          <div style={{ fontSize: 10, fontWeight: 600 }}>{i18nT('apps.mochi.color.current_effect')}</div>
        </div>
        {sourceColors.map(src => (
          <ColorEditorCard key={src} sourceColor={src} targetColor={colorMap[src] || src}
            bodyPart={BODY_PART_KEYS[src] ? i18nT(BODY_PART_KEYS[src]) : src}
            svgContent={idleSvgContent} allColors={sourceColors}
            onChange={color => handleColorChange(src, color)} />
        ))}
      </div>

      <div style={CS.btnRow}>
        <button style={CS.btn} onClick={handleReset}>{i18nT('apps.mochi.color.reset')}</button>
        {!showSaveForm ? (
          <button ref={saveTriggerRef} style={CS.btn} onClick={() => setShowSaveForm(true)}>{i18nT('apps.mochi.color.save_preset')}</button>
        ) : (
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <input
              type="text"
              value={saveNameInput}
              onChange={e => setSaveNameInput(e.target.value)}
              {...ime.bindEnter({ onEnter: handleSaveAsPreset, onEscape: closeSaveForm })}
              aria-label={i18nT('apps.mochi.color.prompt_name')}
              placeholder={i18nT('apps.mochi.color.prompt_name')}
              autoFocus
              style={{
                padding: '5px 10px', borderRadius: 6, border: '1px solid var(--border)',
                background: 'var(--bg-input)', color: 'var(--text)', fontSize: 12, width: 140,
                outline: 'none',
              }}
            />
            <button aria-label={i18nT('apps.mochi.color.save_preset')} style={{ ...CS.btn, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }} onClick={handleSaveAsPreset} disabled={!saveNameInput.trim()}><Check size={14} /></button>
            <button aria-label={i18nT('apps.mochi.editor.cancel')} style={{ ...CS.btn, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }} onClick={() => { setSaveNameInput(''); closeSaveForm() }}><X size={14} /></button>
          </div>
        )}
      </div>
    </div>
  )
}
