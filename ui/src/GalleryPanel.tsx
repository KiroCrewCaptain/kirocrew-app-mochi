/**
 * The Avatars window: every pack with its art, its details, and the ways to
 * choose, import, edit, export and delete one.
 */
import React, { useCallback, useEffect, useId, useRef, useState } from 'react'
import { useDialogFocusTrap } from './host/useDialogFocusTrap'
import { useInlineStyledConfirm } from './host/InlineStyledConfirm'
import { useImeGuard } from '@kirocrew/app-sdk'
import type { PackMeta, SpriteConfig } from './shared/appearanceTypes'
import { REQUIRED_STATES, OPTIONAL_STATES, ALL_MOODS } from './shared/appearanceTypes'
import { toDataUri } from './animationResolver'
import { applySvgColorMap, type ColorMap } from './shared/colorCustomizer'
import { LottieRenderer } from './host/LottieRenderer'
import { SpriteRenderer } from './host/SpriteRenderer'
import {
  Cat,
  Check,
  ChevronDown,
  Download,
  Package,
  Palette,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { resolveActivePackId } from './builtinPacks'
import { PackEditor } from './PackEditor'
import { PetdexImporter } from './PetdexImporter'
import { SpriteImporter, type SpritePackDraft, type SpritePrefillInput } from './SpriteImporter'
import { ColorCustomizerPanel } from './ColorCustomizer'
import { api } from './mochiApi'
import { i18nT } from './host/i18n'
import { moodLabel, stateLabel } from './i18nKeys'

interface PackDetail {
  meta: PackMeta
  animations: Record<string, { content: string; format: 'svg' | 'lottie' | 'sprite' }>
  sprite?: SpriteConfig
  /** The art faces left, so every surface mirrors it. */
  flipX?: boolean
}

type Mode = 'gallery' | 'editor' | 'sprite' | 'petdex'

const S = {
  root: {
    width: '100%',
    height: '100%',
    background: 'var(--bg)',
    color: 'var(--text)',
    display: 'flex',
    flexDirection: 'column' as const,
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    overflow: 'hidden',
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    padding: '14px 20px',
    borderBottom: '1px solid var(--border)',
    background: 'var(--header-bg)',
    backdropFilter: 'blur(12px)',
    flexShrink: 0,
  },
  title: {
    fontSize: 15,
    fontWeight: 600,
    flex: 1,
  },
  headerBtn: {
    padding: '6px 14px',
    borderRadius: 8,
    border: '1px solid var(--border)',
    background: 'var(--bg-input)',
    color: 'var(--text)',
    cursor: 'pointer',
    fontSize: 12,
    whiteSpace: 'nowrap' as const,
    transition: 'background 150ms',
  },
  headerBtnAccent: {
    padding: '6px 14px',
    borderRadius: 8,
    border: 'none',
    background: 'var(--accent)',
    color: 'var(--accent-text)',
    cursor: 'pointer',
    fontSize: 12,
    fontWeight: 600,
    whiteSpace: 'nowrap' as const,
    transition: 'opacity 150ms',
  },
  body: {
    flex: 1,
    overflowY: 'auto' as const,
    padding: 20,
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
    gap: 14,
  },
  card: (isActive: boolean, isSelected: boolean) => ({
    background: 'var(--bg-elevated)',
    borderRadius: 12,
    border: isActive
      ? '2px solid var(--accent)'
      : isSelected
        ? '2px solid var(--border-focus)'
        : '1px solid var(--border)',
    padding: isActive || isSelected ? 11 : 12,
    cursor: 'pointer',
    transition: 'border-color 150ms, box-shadow 150ms',
    boxShadow: isActive ? '0 0 12px var(--accent-glow)' : 'none',
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    gap: 8,
  }),
  thumbnail: {
    width: 80,
    height: 80,
    objectFit: 'contain' as const,
    borderRadius: 8,
    background: 'var(--bg-input)',
  },
  cardName: {
    fontSize: 13,
    fontWeight: 600,
    textAlign: 'center' as const,
    lineHeight: 1.3,
  },
  cardAuthor: {
    fontSize: 11,
    color: 'var(--text-muted)',
    textAlign: 'center' as const,
  },
  badge: (type: 'built-in' | 'custom') => ({
    fontSize: 10,
    padding: '2px 8px',
    borderRadius: 10,
    background: type === 'built-in' ? 'var(--accent-glow)' : 'var(--bg-input)',
    color: type === 'built-in' ? 'var(--accent)' : 'var(--text-muted)',
    border: `1px solid ${type === 'built-in' ? 'var(--accent)' : 'var(--border)'}`,
    fontWeight: 500,
  }),
  activeBadge: {
    fontSize: 10,
    padding: '2px 8px',
    borderRadius: 10,
    background: 'var(--success)',
    color: '#000',
    fontWeight: 600,
    marginLeft: 6,
  },
  detailOverlay: {
    position: 'fixed' as const,
    inset: 0,
    background: 'rgba(0,0,0,0.5)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 100,
  },
  detailPanel: {
    background: 'var(--bg)',
    borderRadius: 16,
    border: '1px solid var(--border)',
    width: '90%',
    maxWidth: 680,
    maxHeight: '85vh',
    overflowY: 'auto' as const,
    padding: 24,
    boxShadow: '0 8px 32px var(--shadow)',
  },
  detailHeader: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    marginBottom: 20,
  },
  detailTitle: {
    fontSize: 16,
    fontWeight: 600,
    flex: 1,
  },
  closeBtn: {
    background: 'none',
    border: 'none',
    color: 'var(--text-muted)',
    cursor: 'pointer',
    fontSize: 20,
    padding: '4px 8px',
    borderRadius: 6,
    lineHeight: 1,
  },
  animGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(90px, 1fr))',
    gap: 10,
    marginBottom: 20,
  },
  animCell: {
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    gap: 4,
  },
  animThumb: {
    width: 64,
    height: 64,
    objectFit: 'contain' as const,
    borderRadius: 8,
    background: 'var(--bg-input)',
    border: '1px solid var(--border)',
  },
  animLabel: {
    fontSize: 10,
    color: 'var(--text-muted)',
    textAlign: 'center' as const,
  },
  sectionLabel: {
    fontSize: 11,
    color: 'var(--text-muted)',
    textTransform: 'uppercase' as const,
    letterSpacing: 1,
    marginBottom: 8,
    marginTop: 16,
  },
  btnRow: {
    display: 'flex',
    gap: 8,
    marginTop: 16,
    flexWrap: 'wrap' as const,
  },
  actionBtn: {
    padding: '8px 18px',
    borderRadius: 8,
    border: '1px solid var(--border)',
    background: 'var(--bg-input)',
    color: 'var(--text)',
    cursor: 'pointer',
    fontSize: 12,
    transition: 'background 150ms',
  },
  applyBtn: {
    padding: '8px 18px',
    borderRadius: 8,
    border: 'none',
    background: 'var(--accent)',
    color: 'var(--accent-text)',
    cursor: 'pointer',
    fontSize: 12,
    fontWeight: 600,
    transition: 'opacity 150ms',
  },
  dangerBtn: {
    padding: '8px 18px',
    borderRadius: 8,
    border: '1px solid var(--danger)',
    background: 'transparent',
    color: 'var(--danger)',
    cursor: 'pointer',
    fontSize: 12,
    transition: 'background 150ms',
  },
  loading: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    height: '100%',
    color: 'var(--text-muted)',
    fontSize: 13,
  },
  error: {
    padding: '12px 16px',
    borderRadius: 8,
    background: 'rgba(239,83,80,0.1)',
    border: '1px solid rgba(239,83,80,0.3)',
    color: 'var(--danger)',
    fontSize: 12,
    marginBottom: 16,
  },
} as const

function WithIcon({ icon: Icon, children, size = 13 }: {
  icon: React.ComponentType<{ size?: number | string }>
  children: React.ReactNode
  size?: number
}) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      <Icon size={size} />
      {children}
    </span>
  )
}

function AnimThumbnail({ content, format, size = 64, spriteConfig, colorMap, flipX }: {
  content: string
  format: 'svg' | 'lottie' | 'sprite'
  size?: number
  spriteConfig?: SpriteConfig | null
  colorMap?: ColorMap | null
  flipX?: boolean
}) {
  const mirror = flipX === true ? 'scaleX(-1)' : 'none'
  if (format === 'svg' && content) {
    const processed = colorMap && Object.keys(colorMap).length > 0
      ? applySvgColorMap(content, colorMap) : content
    return (
      <img
        src={toDataUri(processed)}
        alt=""
        style={{ ...S.animThumb, width: size, height: size, transform: mirror }}
      />
    )
  }
  if (format === 'lottie' && content) {
    return (
      <div style={{ ...S.animThumb, width: size, height: size, overflow: 'hidden', transform: mirror }}>
        <LottieRenderer animationData={content} width={size} height={size} />
      </div>
    )
  }
  if (format === 'sprite' && content) {
    const src = content.startsWith('data:') ? content : `data:image/png;base64,${content}`
    const fw = spriteConfig?.frameWidth || 32
    const fh = spriteConfig?.frameHeight || 32
    return (
      <div style={{ ...S.animThumb, width: size, height: size, overflow: 'hidden', imageRendering: 'pixelated', transform: mirror }}>
        <SpriteRenderer src={src} frameWidth={fw} frameHeight={fh} fps={spriteConfig?.fps || 6} displaySize={size} />
      </div>
    )
  }
  // The pack names this slot but has no art for it, which looks like a slot it leaves out.
  console.warn('[mochi] animation thumbnail has no usable art', {
    format,
    contentLength: content?.length ?? 0,
    contentHead: typeof content === 'string' ? content.slice(0, 24) : String(content),
  })
  return (
    <div style={{
      ...S.animThumb,
      width: size,
      height: size,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      fontSize: size * 0.35,
      color: 'var(--text-faint)',
    }}>
      <Plus size={16} />
    </div>
  )
}

function PackCard({ pack, isActive, isSelected, onClick, thumbnailContent, spriteConfig, colorMap, flipX }: {
  pack: PackMeta
  isActive: boolean
  isSelected: boolean
  onClick: () => void
  thumbnailContent?: string
  spriteConfig?: { frameWidth: number; frameHeight: number; fps: number }
  flipX?: boolean
  colorMap?: ColorMap | null
}) {
  return (
    <div role="button" tabIndex={0} aria-pressed={isSelected} style={S.card(isActive, isSelected)} onClick={onClick}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick() } }}>
      {thumbnailContent ? (
        <AnimThumbnail content={thumbnailContent} format={pack.format} size={80} spriteConfig={spriteConfig} colorMap={pack.id === 'default-mochi' ? colorMap : null} flipX={flipX} />
      ) : (
        <div style={{ ...S.thumbnail, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
          <Cat size={28} />
        </div>
      )}
      <div style={S.cardName}>{pack.name}</div>
      <div style={S.cardAuthor}>{pack.author}</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <span style={S.badge(pack.type)}>
          {pack.type === 'built-in' ? i18nT('apps.mochi.gallery.built_in') : i18nT('apps.mochi.gallery.custom')}
        </span>
        {isActive && <span style={S.activeBadge}><WithIcon icon={Check} size={11}>{i18nT('apps.mochi.gallery.active')}</WithIcon></span>}
      </div>
    </div>
  )
}

const NON_TEXT_INPUTS = new Set(['button', 'checkbox', 'color', 'file', 'image', 'radio', 'range', 'reset', 'submit'])

/** A field where Escape belongs to the typing, not to the sheet. */
function isTextEntry(el: HTMLElement): boolean {
  if (el.isContentEditable || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return true
  return el.tagName === 'INPUT' && !NON_TEXT_INPUTS.has((el as HTMLInputElement).type)
}

function DetailPanel({ detail, isActive, onClose, onApply, onExport, onEdit, onDelete, colorMap }: {
  detail: PackDetail
  isActive: boolean
  onClose: () => void
  onApply: () => void
  onExport: () => void
  onEdit: () => void
  onDelete: () => void
  colorMap?: ColorMap | null
}) {
  const { meta, animations } = detail
  const sc = detail.sprite
  const mirror = detail.flipX ?? sc?.flipX
  const [showColorCustomizer, setShowColorCustomizer] = useState(false)
  const titleId = useId()
  const dialogRef = useRef<HTMLDivElement>(null)
  useDialogFocusTrap(dialogRef, onClose, { handleEscape: false })
  const ime = useImeGuard()
  const onDialogKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Escape' || ime.isComposing(e)) return
    if (isTextEntry(e.target as HTMLElement)) return
    onClose()
  }
  const isDefaultMochi = meta.id === 'default-mochi'
  const thumbColorMap = isDefaultMochi ? colorMap : null

  const stateEntries = REQUIRED_STATES.map((s) => ({
    key: s,
    label: stateLabel(s),
    anim: animations[s],
    required: true,
  }))

  const optionalEntries = OPTIONAL_STATES
    .filter((s) => animations[s])
    .map((s) => ({
      key: s,
      label: stateLabel(s),
      anim: animations[s],
      required: false,
    }))

  const moodEntries = ALL_MOODS
    .filter((m) => animations[m])
    .map((m) => ({
      key: m,
      label: moodLabel(m),
      anim: animations[m],
      required: false,
    }))

  return (
    <div role="presentation" style={S.detailOverlay} onClick={onClose}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} style={S.detailPanel} onClick={(e) => e.stopPropagation()} onKeyDown={onDialogKeyDown}>
        <div style={S.detailHeader}>
          <div style={{ flex: 1 }}>
            <div id={titleId} style={S.detailTitle}>{meta.name}</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
              {meta.author} · {meta.format.toUpperCase()}
            </div>
            {meta.description && (
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4, fontStyle: 'italic' }}>
                {meta.description}
              </div>
            )}
          </div>
          <span style={S.badge(meta.type)}>
            {meta.type === 'built-in' ? i18nT('apps.mochi.gallery.built_in') : i18nT('apps.mochi.gallery.custom')}
          </span>
          {isActive && <span style={S.activeBadge}><WithIcon icon={Check} size={11}>{i18nT('apps.mochi.gallery.active')}</WithIcon></span>}
          <button
            style={S.closeBtn}
            onClick={onClose}
            aria-label={i18nT('apps.mochi.watchPanel.close')}
          ><X size={13} /></button>
        </div>

        {isDefaultMochi && (
          <button
            onClick={() => setShowColorCustomizer(!showColorCustomizer)}
            aria-expanded={showColorCustomizer}
            style={{
              display: 'flex', alignItems: 'center', gap: 6,
              margin: '0 0 12px', padding: '6px 14px',
              borderRadius: 20, border: showColorCustomizer ? '1px solid var(--accent)' : '1px solid var(--border)',
              background: showColorCustomizer ? 'var(--accent-glow)' : 'var(--bg-input)',
              color: showColorCustomizer ? 'var(--accent)' : 'var(--text)',
              cursor: 'pointer', fontSize: 12, fontWeight: 500,
              transition: 'all 200ms ease',
            }}
          >
            <Palette size={13} />
            <ChevronDown size={13} style={{ transition: 'transform 200ms', transform: showColorCustomizer ? 'rotate(180deg)' : 'none' }} />
            {showColorCustomizer ? i18nT('apps.mochi.color.hide_btn') : i18nT('apps.mochi.color.customize_btn')}
          </button>
        )}

        {isDefaultMochi && animations.idle && (
          // Hidden, not removed: a preset name being typed is kept.
          <div style={{ display: showColorCustomizer ? undefined : 'none' }}>
            <ColorCustomizerPanel idleSvgContent={animations.idle.content} />
          </div>
        )}

        <div style={S.sectionLabel}>{i18nT('apps.mochi.gallery.states')}</div>
        <div style={S.animGrid}>
          {[...stateEntries, ...optionalEntries].map(({ key, label, anim }) => (
            <div key={key} style={S.animCell}>
              {anim ? (
                <AnimThumbnail content={anim.content} format={anim.format} spriteConfig={sc} colorMap={thumbColorMap} flipX={mirror} />
              ) : (
                <div style={{ ...S.animThumb, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-faint)', fontSize: 11 }}>{'\u2014'}</div>
              )}
              <div style={S.animLabel}>{label}</div>
            </div>
          ))}
        </div>

        {moodEntries.length > 0 && (
          <>
            <div style={S.sectionLabel}>{i18nT('apps.mochi.gallery.moods')}</div>
            <div style={S.animGrid}>
              {moodEntries.map(({ key, label, anim }) => (
                <div key={key} style={S.animCell}>
                  {anim ? (
                    <AnimThumbnail content={anim.content} format={anim.format} spriteConfig={sc} colorMap={thumbColorMap} flipX={mirror} />
                  ) : (
                    <div style={{ ...S.animThumb, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-faint)', fontSize: 11 }}>{'\u2014'}</div>
                  )}
                  <div style={S.animLabel}>{label}</div>
                </div>
              ))}
            </div>
          </>
        )}

        <div style={S.btnRow}>
          {!isActive && (
            <button style={S.applyBtn} onClick={onApply}>
              <WithIcon icon={Sparkles}>{i18nT('apps.mochi.gallery.apply')}</WithIcon>
            </button>
          )}
          {meta.type === 'custom' && (
            <>
              <button style={S.actionBtn} onClick={onExport}>
                <WithIcon icon={Package}>{i18nT('apps.mochi.gallery.export')}</WithIcon>
              </button>
              <button style={S.actionBtn} onClick={onEdit}>
                <WithIcon icon={Pencil}>{i18nT('apps.mochi.gallery.edit')}</WithIcon>
              </button>
              <button style={S.dangerBtn} onClick={onDelete}>
                <WithIcon icon={Trash2}>{i18nT('apps.mochi.gallery.delete')}</WithIcon>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

export const GalleryPanel: React.FC = () => {
  const { confirm: askConfirm, confirmDialog } = useInlineStyledConfirm()
  const [packs, setPacks] = useState<PackMeta[]>([])
  const [activePackId, setActivePackId] = useState<string>('')
  const [selectedPackId, setSelectedPackId] = useState<string | null>(null)
  const [detail, setDetail] = useState<PackDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  // Shown in the importer, which stays open so the person's work is kept.
  const [packSaveError, setPackSaveError] = useState<string | null>(null)
  const [mode, setMode] = useState<Mode>('gallery')
  const [editingPack, setEditingPack] = useState<PackMeta | undefined>(undefined)
  const [thumbs, setThumbs] = useState<Record<string, string>>({})
  // The PetDex pet on its way to the sprite importer.
  const [prefill, setPrefill] = useState<SpritePrefillInput | undefined>(undefined)
  const [spriteConfigs, setSpriteConfigs] = useState<Record<string, { frameWidth: number; frameHeight: number; fps: number }>>({})
  const [flips, setFlips] = useState<Record<string, boolean>>({})
  const [mochiColorMap, setMochiColorMap] = useState<ColorMap | null>(null)

  const fetchPacks = useCallback(async () => {
    try {
      const list: PackMeta[] = await api.galleryListPacks()
      setPacks(list)

      const thumbMap: Record<string, string> = {}
      const scMap: Record<string, { frameWidth: number; frameHeight: number; fps: number }> = {}
      const flipMap: Record<string, boolean> = {}
      for (const p of list) {
        try {
          const d = await api.galleryGetPackDetail(p.id)
          if (d?.animations?.idle) {
            thumbMap[p.id] = d.animations.idle.content
          }
          if (d?.sprite) scMap[p.id] = d.sprite
          const mirrored = d?.flipX ?? d?.sprite?.flipX
          if (mirrored === true) flipMap[p.id] = true
        } catch {}
      }
      setThumbs(thumbMap)
      setSpriteConfigs(scMap)
      setFlips(flipMap)
    } catch (err: unknown) {
      setError((err as Error)?.message || i18nT('apps.mochi.errors.load_packs'))
    }
  }, [])

  const fetchActiveId = useCallback(async () => {
    try {
      const cfg = await api.getMochiConfig()
      setActivePackId(resolveActivePackId(cfg))
      const cm = await api?.presetsGetColorMap?.('default-mochi').catch(() => undefined)
      setMochiColorMap(cm && Object.keys(cm).length > 0 ? cm : null)
    } catch {
      setActivePackId('default-mochi')
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      setLoading(true)
      await Promise.all([fetchPacks(), fetchActiveId()])
      if (!cancelled) setLoading(false)
    })()
    return () => { cancelled = true }
  }, [fetchPacks, fetchActiveId])

  useEffect(() => {
    const offActive = api.onGalleryActiveChanged((data) => {
      if (data?.packId) setActivePackId(data.packId)
      else void fetchActiveId()
    })
    const offPacks = api.onGalleryPacksChanged(() => {
      fetchPacks()
    })
    const offColor = api.onColorMapChanged?.((data) => {
      if (data.packId === 'default-mochi') {
        setMochiColorMap(data.colorMap && Object.keys(data.colorMap).length > 0 ? data.colorMap : null)
      }
    })
    return () => {
      offActive()
      offPacks()
      offColor?.()
    }
  }, [fetchActiveId, fetchPacks])

  const handleCardClick = useCallback(async (packId: string) => {
    if (selectedPackId === packId) {
      setSelectedPackId(null)
      setDetail(null)
      return
    }
    setSelectedPackId(packId)
    setError(null)
    try {
      const d = await api.galleryGetPackDetail(packId)
      if (d === null) {
        setError(i18nT('apps.mochi.errors.load_pack_detail'))
        setDetail(null)
        return
      }
      setDetail({ meta: d.meta, animations: d.animations, sprite: d.sprite, flipX: d.flipX })
    } catch (err: unknown) {
      setError((err as Error)?.message || i18nT('apps.mochi.errors.load_pack_detail'))
      setDetail(null)
    }
  }, [selectedPackId])

  const handleApply = useCallback(async () => {
    if (!detail) return
    try {
      const result = await api.gallerySetActive(detail.meta.id)
      if (result && !result.ok) {
        setError(result.error || i18nT('apps.mochi.errors.apply_pack'))
        return
      }
      // Only once it is stored, so a card never says Active for a pack that is not.
      setActivePackId(detail.meta.id)
    } catch (err: unknown) {
      setError((err as Error)?.message || i18nT('apps.mochi.errors.apply_pack'))
    }
  }, [detail])

  const [toast, setToast] = useState<string | null>(null)
  const [toastFading, setToastFading] = useState(false)

  const showToast = (msg: string) => {
    setToast(msg); setToastFading(false)
    setTimeout(() => setToastFading(true), 2000)
    setTimeout(() => { setToast(null); setToastFading(false) }, 2500)
  }

  const handleExport = useCallback(async () => {
    if (!detail) return
    try {
      const result = await api.galleryExport(detail.meta.id)
      if (!result) return
      if (result.ok) {
        showToast(i18nT('apps.mochi.gallery.export_success'))
      } else {
        setError(result.error || i18nT('apps.mochi.errors.export'))
      }
    } catch (err: unknown) {
      setError((err as Error)?.message || i18nT('apps.mochi.errors.export'))
    }
  }, [detail])

  const handleEdit = useCallback(() => {
    if (!detail) return
    setEditingPack(detail.meta)
    setSelectedPackId(null)
    setDetail(null)
    setMode(detail.meta.format === 'sprite' ? 'sprite' : 'editor')
  }, [detail])

  const handleDelete = useCallback(async () => {
    if (!detail) return
    const packId = detail.meta.id
    if (!await askConfirm({
      title: i18nT('apps.mochi.gallery.delete_confirm', { name: detail.meta.name }),
      confirmLabel: i18nT('apps.mochi.gallery.delete'),
    })) return
    try {
      const result = await api.galleryDelete(packId)
      if (result && !result.ok) {
        setError(result.error || i18nT('apps.mochi.errors.delete'))
        return
      }
      setSelectedPackId(null)
      setDetail(null)
      fetchPacks()
    } catch (err: unknown) {
      setError((err as Error)?.message || i18nT('apps.mochi.errors.delete'))
    }
  }, [askConfirm, detail, fetchPacks])

  const handleImportBundle = useCallback(async () => {
    try {
      const result = await api.galleryImportBundle()
      if (!result) return
      if (!result.ok) {
        setError(result.error || i18nT('apps.mochi.errors.import'))
        return
      }
      showToast(i18nT('apps.mochi.gallery.import_success'))
    } catch (err: unknown) {
      setError((err as Error)?.message || i18nT('apps.mochi.errors.import'))
    }
  }, [])

  const handleCreateNew = useCallback(() => {
    setEditingPack(undefined)
    setMode('editor')
  }, [])

  if (mode === 'editor') {
    return (
      <PackEditor
        existingPack={editingPack}
        onSave={() => {
          showToast(i18nT(editingPack ? 'apps.mochi.editor.save_success' : 'apps.mochi.editor.create_success'))
          setMode('gallery')
          setEditingPack(undefined)
          fetchPacks()
        }}
        onCancel={() => {
          setMode('gallery')
          setEditingPack(undefined)
        }}
      />
    )
  }

  if (mode === 'petdex') {
    return (
      <PetdexImporter
        onReady={(next) => { setPrefill(next); setEditingPack(undefined); setMode('sprite') }}
        onUseFile={() => { setPrefill(undefined); setEditingPack(undefined); setMode('sprite') }}
        onCancel={() => setMode('gallery')}
      />
    )
  }

  if (mode === 'sprite') {
    return (
      <SpriteImporter
        existingPack={editingPack}
        prefill={prefill}
        saveError={packSaveError}
        onDone={async (result: SpritePackDraft) => {
          setPackSaveError(null)
          const res = await api?.gallerySaveSpritePack?.(result)
          if (!res?.ok) {
            setPackSaveError(res?.error || i18nT('apps.mochi.errors.create_sprite_pack'))
            return
          }
          showToast(i18nT(editingPack ? 'apps.mochi.editor.save_success' : 'apps.mochi.editor.create_success'))
          const packId = result.overwriteId || res.packId
          if (packId && packId === activePackId) {
            void api?.gallerySetActive?.(packId)
          }
          fetchPacks()
          setPrefill(undefined)
          setMode('gallery')
        }}
        onCancel={() => { setPackSaveError(null); setPrefill(undefined); setMode('gallery') }}
      />
    )
  }

  return (
    <div style={S.root}>
      <div style={S.header}>
        <span style={S.title}><WithIcon icon={Palette} size={15}>{i18nT('apps.mochi.gallery.title')}</WithIcon></span>
        <button style={S.headerBtn} onClick={handleImportBundle}>
          <WithIcon icon={Download}>{i18nT('apps.mochi.gallery.import_bundle')}</WithIcon>
        </button>
        <button style={S.headerBtnAccent} onClick={() => setMode('petdex')}>
          <WithIcon icon={Plus}>{i18nT('apps.mochi.petdex.title')}</WithIcon>
        </button>
        <button style={S.headerBtnAccent} onClick={() => { setEditingPack(undefined); setPrefill(undefined); setMode('sprite') }}>
          <WithIcon icon={Plus}>{i18nT('apps.mochi.sprite.title')}</WithIcon>
        </button>
        <button style={S.headerBtnAccent} onClick={handleCreateNew}>
          <WithIcon icon={Plus}>{i18nT('apps.mochi.gallery.create_new')}</WithIcon>
        </button>
      </div>

      <div style={S.body}>
        {toast && (
          <div style={{ padding: '8px 14px', borderRadius: 8, background: 'rgba(76,175,80,0.15)', border: '1px solid rgba(76,175,80,0.3)', color: 'var(--text)', fontSize: 12, marginBottom: 8, animation: toastFading ? 'toastOut 0.5s forwards' : 'toastIn 0.3s ease-out' }}>{toast}</div>
        )}
        {error && (
          <div style={S.error}>
            <span>{error}</span>
            <button
              onClick={() => setError(null)}
              aria-label={i18nT('apps.mochi.chatPanel.dismiss')}
              style={{ float: 'right', background: 'none', border: 'none', color: 'var(--danger)', cursor: 'pointer', fontSize: 14 }}
            ><X size={13} /></button>
          </div>
        )}

        {loading ? (
          <div style={S.loading}>{i18nT('apps.mochi.gallery.loading')}</div>
        ) : packs.length === 0 ? (
          <div style={S.loading}>{i18nT('apps.mochi.gallery.empty')}</div>
        ) : (
          <div style={S.grid}>
            {packs.map((pack) => (
              <PackCard
                key={pack.id}
                pack={pack}
                isActive={pack.id === activePackId}
                isSelected={pack.id === selectedPackId}
                onClick={() => handleCardClick(pack.id)}
                thumbnailContent={thumbs[pack.id]}
                spriteConfig={spriteConfigs[pack.id]}

                colorMap={mochiColorMap}
                flipX={flips[pack.id]}
              />
            ))}
          </div>
        )}
      </div>

      {detail && selectedPackId && (
        <DetailPanel
          detail={detail}
          isActive={detail.meta.id === activePackId}
          onClose={() => { setSelectedPackId(null); setDetail(null) }}
          onApply={handleApply}
          onExport={handleExport}
          onEdit={handleEdit}
          onDelete={handleDelete}

          colorMap={mochiColorMap}
        />
      )}
      {confirmDialog}
    </div>
  )
}
