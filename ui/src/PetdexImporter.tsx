/**
 * Gets a pet from PetDex: by name or link, from the ones already installed, or
 * from a file. The sprite importer then maps its rows.
 */
import React, { useCallback, useEffect, useId, useState } from 'react'

import {
  petdexPrefill,
  type PetdexInstalled,
  type PetdexPet,
} from './petdexImport'
import { api } from './mochiApi'
import type { SpritePrefillInput } from './SpriteImporter'
import { i18nT } from './host/i18n'
import { useImeGuard } from '@kirocrew/app-sdk'

interface Props {
  /** The pet is here; go on to the mapping. */
  onReady: (prefill: SpritePrefillInput) => void
  /** The person has a sheet of their own. */
  onUseFile: () => void
  onCancel: () => void
}

const S: Record<string, React.CSSProperties> = {
  root: { display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' },
  header: {
    display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px',
    borderBottom: '1px solid var(--border)', flexShrink: 0,
  },
  title: { fontSize: 13, fontWeight: 600, flex: 1 },
  body: { flex: 1, overflowY: 'auto', padding: 14, display: 'flex', flexDirection: 'column', gap: 18 },
  section: { display: 'flex', flexDirection: 'column', gap: 8 },
  label: { fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.4, color: 'var(--text-muted)' },
  hint: { fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.5 },
  inputRow: { display: 'flex', gap: 8 },
  input: {
    flex: 1, background: 'var(--bg-input)', border: '1px solid var(--border)',
    borderRadius: 6, padding: '6px 10px', color: 'var(--text)', fontSize: 12, outline: 'none',
  },
  btn: {
    padding: '6px 14px', borderRadius: 6, fontSize: 12, cursor: 'pointer',
    border: '1px solid var(--border)', background: 'var(--bg-input)', color: 'var(--text)',
  },
  btnAccent: {
    padding: '6px 14px', borderRadius: 6, fontSize: 12, cursor: 'pointer',
    border: '1px solid var(--accent)', background: 'var(--accent)', color: 'var(--accent-text)',
  },
  petRow: {
    display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px',
    borderRadius: 6, border: '1px solid var(--border)', background: 'var(--bg-input)',
    cursor: 'pointer', textAlign: 'left', width: '100%', color: 'var(--text)',
  },
  petName: { fontSize: 12, fontWeight: 600 },
  petDesc: { fontSize: 11, color: 'var(--text-muted)' },
  error: {
    fontSize: 11, color: 'var(--danger, #e5534b)', background: 'var(--bg-input)',
    border: '1px solid var(--danger, #e5534b)', borderRadius: 6, padding: '6px 10px',
  },
}

/** The pixel size of an image. */
function measure(uri: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight })
    img.onerror = () => reject(new Error('could not read that spritesheet'))
    img.src = uri
  })
}

export const PetdexImporter: React.FC<Props> = ({ onReady, onUseFile, onCancel }) => {
  const ime = useImeGuard()
  const [slug, setSlug] = useState('')
  const byNameLabelId = useId()
  const [installed, setInstalled] = useState<PetdexInstalled[]>([])
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    api?.petdexListInstalled?.().then((pets) => {
      if (alive) setInstalled(pets)
    })
    return () => { alive = false }
  }, [])

  const take = useCallback(
    async (which: string, source: 'local' | 'remote') => {
      setError(null)
      setBusy(which)
      try {
        const result = await api?.petdexImport?.(which, source)
        if (!result) return setError(i18nT('apps.mochi.petdex.unavailable'))
        if (!result.ok) return setError(result.error)
        const pet: PetdexPet = result.value
        const uri = `data:${pet.imageMime};base64,${pet.imageBase64}`
        const { width, height } = await measure(uri)
        onReady(petdexPrefill(pet, width, height))
      } catch (err) {
        setError((err instanceof Error ? err.message : '') || i18nT('apps.mochi.petdex.failed'))
      } finally {
        setBusy(null)
      }
    },
    [onReady],
  )

  const submitSlug = useCallback(() => {
    const value = slug.trim()
    if (value !== '') void take(value, 'remote')
  }, [slug, take])

  return (
    <div style={S.root}>
      <div style={S.header}>
        <span style={S.title}>{i18nT('apps.mochi.petdex.title')}</span>
        <button style={S.btn} onClick={onCancel}>{i18nT('apps.mochi.petdex.cancel')}</button>
      </div>

      <div style={S.body}>
        {error && <div style={S.error}>{error}</div>}

        <div style={S.section}>
          <div id={byNameLabelId} style={S.label}>{i18nT('apps.mochi.petdex.by_name')}</div>
          <div style={S.inputRow}>
            <input
              style={S.input}
              aria-labelledby={byNameLabelId}
              value={slug}
              placeholder={i18nT('apps.mochi.petdex.name_placeholder')}
              onChange={(e) => setSlug(e.target.value)}
              {...ime.bindEnter({ onEnter: submitSlug })}
              disabled={busy !== null}
            />
            <button
              style={S.btnAccent}
              onClick={submitSlug}
              disabled={busy !== null || slug.trim() === ''}
            >
              {busy !== null ? i18nT('apps.mochi.petdex.fetching') : i18nT('apps.mochi.petdex.fetch')}
            </button>
          </div>
          <div style={S.hint}>{i18nT('apps.mochi.petdex.network_note')}</div>
        </div>

        <div style={S.section}>
          <div style={S.label}>{i18nT('apps.mochi.petdex.installed')}</div>
          {installed.length === 0 ? (
            <div style={S.hint}>{i18nT('apps.mochi.petdex.none_installed')}</div>
          ) : (
            installed.map((pet) => (
              <button
                key={pet.slug}
                style={S.petRow}
                onClick={() => void take(pet.slug, 'local')}
                disabled={busy !== null}
              >
                <span style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: 1 }}>
                  <span style={S.petName}>{pet.name}</span>
                  {pet.description && <span style={S.petDesc}>{pet.description}</span>}
                </span>
              </button>
            ))
          )}
        </div>

        <div style={S.section}>
          <div style={S.label}>{i18nT('apps.mochi.petdex.own_file')}</div>
          <div style={S.hint}>{i18nT('apps.mochi.petdex.own_file_hint')}</div>
          <div>
            <button style={S.btn} onClick={onUseFile} disabled={busy !== null}>
              {i18nT('apps.mochi.petdex.choose_file')}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
