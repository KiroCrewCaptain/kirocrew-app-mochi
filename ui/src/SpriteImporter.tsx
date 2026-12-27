/**
 * Turns a sprite sheet into a pack: its frame size, and a row for each animation.
 */
import React, { useCallback, useEffect, useId, useRef, useState } from 'react'
import { FolderOpen, Plus } from 'lucide-react'
import { REQUIRED_STATES, ALL_MOODS, OPTIONAL_STATES, type PackMeta } from './shared/appearanceTypes'
import { SpriteRenderer } from './host/SpriteRenderer'
import { PackInfoHeader } from './PackInfoHeader'
import { SaveDialog } from './SaveDialog'
import { EditorFooter } from './EditorFooter'
import { NumberField } from './NumberField'
import { detectFrameSize } from './spriteDetect'
import {
  derivePetdexGrid,
  PETDEX_FPS,
  PETDEX_SLOT_ROWS,
} from './petdexImport'
import { useSaveWithDialog } from './editorHooks'

import { api } from './mochiApi'
import { unreadSlots } from './packDetail'
import { i18nT } from './host/i18n'
import { moodLabel, stateLabel } from './i18nKeys'

interface RowPreview {
  index: number
  dataUri: string
  frameCount: number
}

/** A sheet and the mapping to start from. The person can change all of it. */
export interface SpritePrefillInput {
  name: string
  author: string
  description: string
  imageUri: string
  /** 0 when the grid is not known. */
  frameWidth: number
  frameHeight: number
  fps: number
  rowAssignments: Record<string, number>
}

/** What Save sends. A `type`, so it fits the route's open record. */
export type SpritePackDraft = {
  name: string
  author: string
  description: string
  frameWidth: number
  frameHeight: number
  fps: number
  flipX: boolean
  offsetY: number
  sourceImage?: string
  assignments: Record<string, string>
  rowAssignments: Record<string, number>
  /** The pack to replace. */
  overwriteId?: string
}

interface Props {
  existingPack?: PackMeta
  prefill?: SpritePrefillInput
  onDone: (result: SpritePackDraft) => void
  onCancel: () => void
  saveError?: string | null
}

export const SpriteImporter: React.FC<Props> = ({
  existingPack,
  prefill,
  onDone,
  onCancel,
  saveError,
}) => {
  const [imgSrc, setImgSrc] = useState<string | null>(prefill?.imageUri ?? null)
  const [imgW, setImgW] = useState(0)
  const [imgH, setImgH] = useState(0)
  const [frameW, setFrameW] = useState(prefill?.frameWidth || 32)
  const [frameH, setFrameH] = useState(prefill?.frameHeight || 32)
  const [fps, setFps] = useState(prefill?.fps || 8)
  const [flipX, setFlipX] = useState(false)
  const [offsetY, setOffsetY] = useState(0)
  const [rows, setRows] = useState<RowPreview[]>([])
  const slotIdBase = useId()
  const [petdexDetected, setPetdexDetected] = useState(false)
  const [assignments, setAssignments] = useState<Record<string, number | null>>(() => {
    const init: Record<string, number | null> = {}
    for (const s of REQUIRED_STATES) init[s] = null
    for (const s of OPTIONAL_STATES) init[s] = null
    for (const m of ALL_MOODS) init[m] = null
    for (const [slot, row] of Object.entries(prefill?.rowAssignments ?? {})) {
      if (slot in init) init[slot] = row
    }
    return init
  })
  const [name, setName] = useState(existingPack?.name || prefill?.name || '')
  const [author, setAuthor] = useState(existingPack?.author || prefill?.author || '')
  const [description, setDescription] = useState(
    existingPack?.description || prefill?.description || '',
  )

  // The stored mapping of a pack being edited, applied once its rows are cut.
  const pendingAssignments = useRef<Record<string, number | null> | null>(null)
  const originalSnapshot = useRef<string | null>(null)
  // A pack whose sheet or art was not read is not saved, because that would erase it.
  // A newly picked sheet replaces all of it.
  const readWhole = useRef(!existingPack)
  const [readError, setReadError] = useState<string | null>(null)

  const snap = () => JSON.stringify({ name, author, description, flipX, frameW, frameH, fps, offsetY, assignments })
  const isDirty = !existingPack || originalSnapshot.current === null || snap() !== originalSnapshot.current

  // Runs once: later it would overwrite what the person changed.
  useEffect(() => {
    if (!existingPack) return
    api?.galleryGetPackDetail?.(existingPack.id).then(async (d) => {
      if (!d) return
      readWhole.current = true
      if (!d.sprite) return
      setFrameW(d.sprite.frameWidth || 32)
      setFrameH(d.sprite.frameHeight || 32)
      setFps(d.sprite.fps || 8)
      if (d.sprite.flipX) setFlipX(true)
      if (d.sprite.offsetY) setOffsetY(d.sprite.offsetY)

      const loadedAssignments: Record<string, number | null> = {}
      for (const s of REQUIRED_STATES) loadedAssignments[s] = null
      for (const s of OPTIONAL_STATES) loadedAssignments[s] = null
      for (const m of ALL_MOODS) loadedAssignments[m] = null
      if (d.sprite.rowAssignments) {
        const ra = d.sprite.rowAssignments as Record<string, number>
        for (const [k, v] of Object.entries(ra)) loadedAssignments[k] = v
      }
      pendingAssignments.current = loadedAssignments

      originalSnapshot.current = JSON.stringify({
        name: existingPack.name || '', author: existingPack.author || '', description: existingPack.description || '',
        flipX: !!d.sprite.flipX, frameW: d.sprite.frameWidth || 32, frameH: d.sprite.frameHeight || 32,
        fps: d.sprite.fps || 8, offsetY: d.sprite.offsetY || 0, assignments: loadedAssignments,
      })

      let sourceLoaded = false
      if (d.sprite.source) {
        const b64 = await api?.galleryReadPackFile?.(existingPack.id, d.sprite.source)
        if (b64) { setImgSrc(`data:image/png;base64,${b64}`); sourceLoaded = true }
      }
      if (!sourceLoaded) {
        readWhole.current = !d.sprite.source && unreadSlots(d).length === 0
        const anims = d.animations as Record<string, { content: string; format: string }>
        const rowMap = new Map<string, number>()
        const fallbackRows: RowPreview[] = []
        const fa: Record<string, number | null> = {}
        for (const s of REQUIRED_STATES) fa[s] = null
        for (const s of OPTIONAL_STATES) fa[s] = null
        for (const m of ALL_MOODS) fa[m] = null
        for (const [key, anim] of Object.entries(anims)) {
          const uri = anim.content.startsWith('data:') ? anim.content : `data:image/png;base64,${anim.content}`
          if (!rowMap.has(uri)) {
            rowMap.set(uri, fallbackRows.length)
            fallbackRows.push({ index: fallbackRows.length, dataUri: uri, frameCount: 0 })
          }
          fa[key] = rowMap.get(uri)!
        }
        setRows(fallbackRows)
        setAssignments(fa)
        pendingAssignments.current = null
        originalSnapshot.current = JSON.stringify({
          name: existingPack.name || '', author: existingPack.author || '', description: existingPack.description || '',
          flipX: !!d.sprite.flipX, frameW: d.sprite.frameWidth || 32, frameH: d.sprite.frameHeight || 32,
          fps: d.sprite.fps || 8, offsetY: d.sprite.offsetY || 0, assignments: fa,
        })
      }
    }).catch(() => {
      // Not read: Save says so.
    })
  }, [])

  const handleSelectFile = useCallback(async () => {
    const result = await api?.importSpriteFile?.()
    if (!result || result.ok === false) return
    readWhole.current = true
    setReadError(null)
    const { content, mime } = result.value ?? result
    const uri = `data:${mime || 'image/png'};base64,${content}`
    const img = new Image()
    img.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = img.naturalWidth
      canvas.height = img.naturalHeight
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!
      ctx.drawImage(img, 0, 0)
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height)
      // A sheet with the PetDex grid gets its frame size and rows.
      const petdex = derivePetdexGrid(img.naturalWidth, img.naturalHeight)
      if (petdex.matchesConvention) {
        setFrameW(petdex.frameWidth)
        setFrameH(petdex.frameHeight)
        setFps(PETDEX_FPS)
        setOffsetY(0)
        setPetdexDetected(true)
        setAssignments((prev) => {
          const next = { ...prev }
          for (const [slot, row] of Object.entries(PETDEX_SLOT_ROWS)) {
            if (slot in next && next[slot] == null && row < petdex.rows) next[slot] = row
          }
          return next
        })
        setImgSrc(uri)
        return
      }
      setPetdexDetected(false)
      const detected = detectFrameSize(imageData)
      if (detected.frameWidth > 0 && detected.frameWidth < img.naturalWidth) setFrameW(detected.frameWidth)
      if (detected.frameHeight > 0 && detected.frameHeight < img.naturalHeight) setFrameH(detected.frameHeight)
      if (detected.offsetY > 0) setOffsetY(detected.offsetY)
      setImgSrc(uri)
    }
    img.src = uri
  }, [])

  useEffect(() => {
    if (!imgSrc) return
    const img = new Image()
    const onLoad = () => {
      const iw = img.naturalWidth
      const ih = img.naturalHeight
      setImgW(iw)
      setImgH(ih)
      const fw = frameW || 32
      const fh = frameH || 32
      const effectiveH = ih - offsetY
      const numRows = Math.ceil(effectiveH / fh)
      const cols = Math.floor(iw / fw)
      const newRows: RowPreview[] = []
      const canvas = document.createElement('canvas')
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!

      for (let r = 0; r < numRows; r++) {
        const srcY = offsetY + r * fh
        const rowH = Math.min(fh, ih - srcY)
        if (rowH <= 0) break
        canvas.width = cols * fw
        canvas.height = rowH
        ctx.clearRect(0, 0, canvas.width, rowH)
        ctx.drawImage(img, 0, srcY, cols * fw, rowH, 0, 0, cols * fw, rowH)
        newRows.push({ index: r, dataUri: canvas.toDataURL('image/png'), frameCount: cols })
      }
      setRows(newRows)

      if (pendingAssignments.current) {
        setAssignments(pendingAssignments.current)
        pendingAssignments.current = null
      }
    }
    img.addEventListener('load', onLoad)
    img.src = imgSrc
    return () => img.removeEventListener('load', onLoad)
  }, [imgSrc, frameW, frameH, offsetY])

  const missingStates = REQUIRED_STATES.filter(s => assignments[s] == null)
  const canSave = missingStates.length === 0 && name.trim().length > 0 && isDirty
  const { showSaveDialog, triggerSave, confirmOverwrite, confirmSaveNew, cancelDialog } = useSaveWithDialog(existingPack, isDirty)

  const doSave = useCallback((asNew: boolean) => {
    if (!readWhole.current) {
      setReadError(i18nT('apps.mochi.errors.load_pack_data'))
      return
    }
    const result: Record<string, string> = {}
    const rowAssignments: Record<string, number> = {}
    for (const [key, rowIdx] of Object.entries(assignments)) {
      if (rowIdx != null && rows[rowIdx]) {
        result[key] = rows[rowIdx].dataUri
        rowAssignments[key] = rowIdx
      }
    }
    const data: SpritePackDraft = { name, author, description, frameWidth: frameW, frameHeight: frameH, fps, flipX, offsetY, sourceImage: imgSrc || undefined, assignments: result, rowAssignments }
    if (!asNew && existingPack) data.overwriteId = existingPack.id
    onDone(data)
  }, [name, author, description, frameW, frameH, fps, flipX, offsetY, imgSrc, assignments, rows, existingPack, onDone])

  const S = {
    container: { display: 'flex', flexDirection: 'column' as const, height: '100%', color: 'var(--text)', background: 'var(--bg)' },
    body: { flex: 1, overflowY: 'auto' as const, padding: '12px 20px' },
    select: { background: 'var(--bg-input)', border: '1px solid var(--border)', borderRadius: 6, padding: '4px 8px', color: 'var(--text)', fontSize: 12, outline: 'none' },
    section: { marginBottom: 12 },
    sectionLabel: { fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase' as const, letterSpacing: 1, marginBottom: 6 },
  }

  const renderSlotCard = (slot: string, label: string, required: boolean) => {
    const rowIdx = assignments[slot]
    const row = rowIdx != null ? rows[rowIdx] : null
    const border = required
      ? (row ? '1.5px solid var(--accent)' : '1.5px dashed var(--border)')
      : (row ? '1px solid var(--border)' : '1px dashed var(--border)')
    return (
      <div key={slot} style={{
        background: 'var(--bg-input)', borderRadius: 8, padding: 8,
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
        border,
      }}>
        <div style={{ width: 64, height: 64, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', transform: flipX ? 'scaleX(-1)' : 'none' }}>
          {row ? <SpriteRenderer src={row.dataUri} frameWidth={frameW} frameHeight={frameH} fps={fps} displaySize={64} /> : <span style={{ fontSize: 24, color: 'var(--text-faint)' }}><Plus size={14} /></span>}
        </div>
        {required
          ? <label htmlFor={`${slotIdBase}-${slot}`} style={{ fontSize: 11, fontWeight: 600, color: 'var(--text)' }}>{label} *</label>
          : <label htmlFor={`${slotIdBase}-${slot}`} style={{ fontSize: 11, color: 'var(--text-muted)' }}>{label}</label>}
        <select id={`${slotIdBase}-${slot}`} value={rowIdx ?? ''} onChange={e => setAssignments(prev => ({ ...prev, [slot]: e.target.value === '' ? null : Number(e.target.value) }))} style={{ ...S.select, width: '100%', fontSize: 10 }}>
          <option value="">{'\u2014'}</option>
          {rows.map(r => <option key={r.index} value={r.index}>{i18nT('apps.mochi.sprite.row_n', { n: r.index + 1 })}</option>)}
        </select>
      </div>
    )
  }

  return (
    <div style={S.container}>
      <PackInfoHeader
        title={existingPack ? i18nT('apps.mochi.sprite.edit_title') : i18nT('apps.mochi.sprite.title')}
        name={name} author={author} description={description} flipX={flipX}
        onNameChange={setName} onAuthorChange={setAuthor} onDescriptionChange={setDescription} onFlipXChange={setFlipX}
      />

      <div style={S.body}>
        <div style={{ ...S.section, display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' as const }}>
          <button onClick={handleSelectFile} style={{
            padding: '6px 14px', borderRadius: 6, fontSize: 12, cursor: 'pointer',
            border: '1px solid var(--border)', background: 'var(--bg-input)', color: 'var(--text)',
            display: 'inline-flex', alignItems: 'center', gap: 6,
          }}><FolderOpen size={13} /> {imgSrc ? i18nT('apps.mochi.sprite.change_file') : i18nT('apps.mochi.sprite.select_file')}</button>
          <NumberField label={i18nT('apps.mochi.sprite.frame_width')} value={frameW} min={8} max={512} onChange={setFrameW} />
          <NumberField label={i18nT('apps.mochi.sprite.frame_height')} value={frameH} min={8} max={512} onChange={setFrameH} />
          <NumberField label={i18nT('apps.mochi.sprite.fps')} value={fps} min={1} max={60} onChange={setFps} />
          <NumberField label={i18nT('apps.mochi.sprite.offset_y')} value={offsetY} onChange={setOffsetY} />
        </div>

        {imgSrc && (
          <div style={S.section}>
            <div style={S.sectionLabel}>{i18nT('apps.mochi.sprite.preview')} {i18nT('apps.mochi.sprite.dimensions', { w: imgW, h: imgH, cols: Math.floor(imgW / (frameW || 1)), rows: Math.floor(imgH / (frameH || 1)) })}</div>
            <div style={{ background: 'var(--bg-input)', borderRadius: 8, padding: 8, overflow: 'auto', maxHeight: 250, position: 'relative' }}>
              <div style={{ position: 'relative', display: 'inline-block' }}>
                <img src={imgSrc} alt="" style={{ imageRendering: 'pixelated', display: 'block', maxWidth: 'none', minWidth: 400 }} />
                {frameH > 0 && Array.from({ length: Math.ceil(imgH / frameH) }, (_, i) => i > 0 && (
                  <div key={`h${i}`} style={{ position: 'absolute', left: 0, right: 0, top: `${((i * frameH + offsetY) / imgH) * 100}%`, height: 1, background: 'var(--accent)' }} />
                ))}
                {frameW > 0 && Array.from({ length: Math.floor(imgW / frameW) }, (_, i) => i > 0 && (
                  <div key={`v${i}`} style={{ position: 'absolute', top: 0, bottom: 0, left: `${(i * frameW / imgW) * 100}%`, width: 1, background: 'var(--accent)' }} />
                ))}
              </div>
            </div>
          </div>
        )}

        {(petdexDetected || (prefill?.rowAssignments && Object.keys(prefill.rowAssignments).length > 0)) && (
          <div style={{
            fontSize: 11, color: 'var(--text-muted)', background: 'var(--bg-input)',
            border: '1px solid var(--border)', borderRadius: 6, padding: '6px 10px',
            margin: '0 0 8px',
          }}>{i18nT('apps.mochi.sprite.petdex_prefilled')}</div>
        )}

        {rows.length > 0 && (
          <div style={S.section}>
            <div style={S.sectionLabel}>{i18nT('apps.mochi.sprite.rows')} ({rows.length})</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(100px, 1fr))', gap: 8 }}>
              {rows.map(row => (
                <div key={row.index} style={{
                  background: 'var(--bg-input)', borderRadius: 8, padding: 8,
                  display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
                }}>
                  <div style={{ width: 80, height: 80, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', transform: flipX ? 'scaleX(-1)' : 'none' }}>
                    <SpriteRenderer src={row.dataUri} frameWidth={frameW} frameHeight={frameH} fps={fps} displaySize={72} />
                  </div>
                  <span style={{ fontSize: 11, color: 'var(--text)', fontWeight: 600 }}>{i18nT('apps.mochi.sprite.row_n', { n: row.index + 1 })}</span>
                  <span style={{ fontSize: 10, color: 'var(--text-faint)' }}>{i18nT('apps.mochi.sprite.frames_short', { count: row.frameCount })}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {rows.length > 0 && (
          <div style={S.section}>
            <div style={S.sectionLabel}>{i18nT('apps.mochi.editor.required_states')}</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(100px, 1fr))', gap: 8 }}>
              {REQUIRED_STATES.map(s => renderSlotCard(s, stateLabel(s), true))}
            </div>
            <div style={{ ...S.sectionLabel, marginTop: 12 }}>{i18nT('apps.mochi.editor.optional_states')}</div>
            <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 6, marginTop: -4 }}>{i18nT('apps.mochi.editor.peek_hint')}</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(100px, 1fr))', gap: 8 }}>
              {OPTIONAL_STATES.map(s => renderSlotCard(s, stateLabel(s), false))}
            </div>
            <div style={{ ...S.sectionLabel, marginTop: 12 }}>{i18nT('apps.mochi.editor.moods')}</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(100px, 1fr))', gap: 8 }}>
              {ALL_MOODS.map(m => renderSlotCard(m, moodLabel(m), false))}
            </div>
          </div>
        )}
      </div>

      <EditorFooter
        missingStates={rows.length > 0 ? missingStates : []}
        canSave={canSave}
        saveError={readError ?? saveError}
        onCancel={onCancel}
        onSave={() => triggerSave(doSave)}
      />
      <SaveDialog
        visible={showSaveDialog}
        onOverwrite={() => confirmOverwrite(doSave)}
        onSaveNew={() => confirmSaveNew(doSave)}
        onCancel={cancelDialog}
      />
    </div>
  )
}
