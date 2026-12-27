/**
 * What Mochi's windows ask for, in one place: the packs, colours and settings
 * behind the app's own routes, the file pickers, and the changes other windows
 * announce. A call a button waits on answers a `Result`, so a refusal has a
 * reason to show.
 */
import { getSettings, updateSettings } from './api'
import type { MochiSettings } from './api'
import { BUILTIN_MOCHI_ID, builtinPackMetas, isBuiltinPack, resolveActivePackId } from './builtinPacks'
import { announceChange, onChange } from './desktop/bridge'
import { appFetch } from './host/appFetch'
import { packFileUrl, resolvePackDetail, toBase64 } from './packDetail'
import type { PetdexInstalled, PetdexPet } from './petdexImport'
import type { PackMeta, Result } from './shared/appearanceTypes'
import { BUILT_IN_CAT_PRESETS } from './shared/builtInCatPresets'
import type { CatPreset } from './shared/catPresets'
import type { ColorMap } from './shared/colorCustomizer'

const API = '/api/apps/mochi'

function postJson(path: string, body: unknown): Promise<Response> {
  return appFetch(`${API}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

function reason(err: unknown, fallback: string): { ok: false; error: string } {
  return { ok: false, error: err instanceof Error ? err.message : fallback }
}

// Settings

/** The stored settings, or `undefined` when they cannot be read. */
export async function getMochiConfig(): Promise<MochiSettings | undefined> {
  return getSettings().catch(() => undefined)
}

// A save that keeps what is stored beside it reads the settings first, and those
// reads throw. A failed one must end the save: taken for "nothing stored", it
// would erase the rest.

/** The colours of *packId*: its own map, else the cat preset chosen for it. */
async function presetsGetColorMap(packId: string): Promise<ColorMap | undefined> {
  return colorMapOf(await getSettings(), packId)
}

export function colorMapOf(config: MochiSettings, packId: string): ColorMap | undefined {
  const maps = config.colorMaps as Record<string, ColorMap> | undefined
  const own = maps?.[packId] ?? maps?.[BUILTIN_MOCHI_ID]
  if (own !== undefined && Object.keys(own).length > 0) return own
  return BUILT_IN_CAT_PRESETS.find((preset) => preset.id === config.catPreset)?.colorMap
}

/** Save one pack's colours and keep the others'. */
async function gallerySetColorMap(packId: string, map: ColorMap): Promise<void> {
  const { colorMaps } = await getSettings()
  await updateSettings({ colorMaps: { ...colorMaps, [packId]: map } })
  announceChange('settings')
}

async function presetsLoadCustom(): Promise<CatPreset[]> {
  return ((await getSettings()).customPresets ?? []) as CatPreset[]
}

/** Replace the person's presets. *presets* starts from a list that was read. */
async function presetsSaveCustom(presets: CatPreset[]): Promise<void> {
  await updateSettings({ customPresets: presets })
}

/** Make *packId* the pet's appearance, and check in the answer that it was stored. */
async function gallerySetActive(packId: string): Promise<Result<null>> {
  try {
    const res = await postJson('/settings', { activeAppearance: packId })
    if (!res.ok) return { ok: false, error: `could not apply the appearance (${res.status})` }
    const saved = (await res.json().catch(() => null)) as { activeAppearance?: unknown } | null
    if (saved !== null && saved.activeAppearance !== packId) {
      return {
        ok: false,
        error: `the appearance did not stick \u2014 stored value is ${String(saved.activeAppearance)}`,
      }
    }
    announceChange('settings')
    return { ok: true, value: null }
  } catch (err) {
    return reason(err, 'Failed to apply pack')
  }
}

// Packs

/** The built-in packs first, then the person's own. */
async function galleryListPacks(): Promise<PackMeta[]> {
  const res = await appFetch(`${API}/packs`)
  const body = res.ok ? ((await res.json()) as { packs?: unknown } | null) : null
  const own = Array.isArray(body?.packs) ? (body.packs as PackMeta[]) : []
  return [...builtinPackMetas(), ...own.filter((pack) => !isBuiltinPack(pack.id))]
}

/** One file of a pack as base64, or `null` when it cannot be read. */
async function galleryReadPackFile(packId: string, filename: string): Promise<string | null> {
  try {
    const res = await appFetch(packFileUrl(packId, filename))
    return res.ok ? toBase64(await res.arrayBuffer()) : null
  } catch {
    return null
  }
}

async function galleryDelete(packId: string): Promise<Result<null>> {
  const res = await appFetch(`${API}/packs/${encodeURIComponent(packId)}`, { method: 'DELETE' })
  if (!res.ok) return { ok: false, error: 'Delete failed' }
  announceChange('packs')
  // Deleting the pack in use sets the pet back to the default one.
  announceChange('settings')
  return { ok: true, value: null }
}

/** Save a sprite sheet with its row mapping. */
async function gallerySaveSpritePack(
  data: Record<string, unknown>,
): Promise<{ ok: boolean; packId?: string; error?: string }> {
  const res = await postJson('/packs', data)
  const body = (await res.json().catch(() => ({}))) as { packId?: string; error?: string }
  if (!res.ok) return { ok: false, error: body?.error ?? `save failed (${res.status})` }
  announceChange('packs')
  return { ok: true, packId: body?.packId }
}

/** A pack a route stored, from its answer. */
async function storedPack(res: Response, action: string): Promise<Result<PackMeta>> {
  const body = (await res.json().catch(() => ({}))) as { error?: string; meta?: PackMeta }
  if (!res.ok || body.meta === undefined) {
    return { ok: false, error: body.error ?? `${action} failed (${res.status})` }
  }
  announceChange('packs')
  return { ok: true, value: body.meta }
}

/** Save a pack drawn slot by slot. */
async function gallerySavePack(pack: unknown): Promise<Result<PackMeta>> {
  try {
    return await storedPack(await postJson('/packs/content', pack), 'Save')
  } catch (err) {
    return reason(err, 'Save failed')
  }
}

/** Download a pack as `<id>.mochipack.zip`. */
async function galleryExport(packId: string): Promise<Result<null>> {
  try {
    const res = await appFetch(`${API}/packs/${encodeURIComponent(packId)}/export`)
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string }
      return { ok: false, error: body.error ?? `Export failed (${res.status})` }
    }
    const url = URL.createObjectURL(await res.blob())
    const link = document.createElement('a')
    link.href = url
    link.download = `${packId}.mochipack.zip`
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
    return { ok: true, value: null }
  } catch (err) {
    return reason(err, 'Export failed')
  }
}

// Files the person picks

/** Ask for a file; `null` when the person cancels. */
function pickFile(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = accept
    input.style.display = 'none'
    const finish = () => {
      input.remove()
      resolve(input.files?.[0] ?? null)
    }
    input.addEventListener('cancel', finish)
    input.addEventListener('change', finish)
    document.body.appendChild(input)
    input.click()
  })
}

/** Import a `.mochipack.zip`; `null` when the person cancels. */
async function galleryImportBundle(): Promise<Result<PackMeta> | null> {
  const file = await pickFile('.zip,.mochipack.zip,application/zip')
  if (file === null) return null
  try {
    const res = await appFetch(`${API}/packs/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/zip' },
      body: file,
    })
    return await storedPack(res, 'Import')
  } catch (err) {
    return reason(err, 'Import failed')
  }
}

/** Pick a sprite sheet: its base64 content and its real type. */
async function importSpriteFile(): Promise<Result<{ content: string; mime: string }> | null> {
  const file = await pickFile('image/png,image/webp,image/gif,image/jpeg')
  if (file === null) return null
  try {
    return { ok: true, value: { content: toBase64(await file.arrayBuffer()), mime: file.type || 'image/png' } }
  } catch {
    return { ok: false, error: 'Could not read that file' }
  }
}

/** The pack editor's "Select file". Kiro Crew's own window answers it the same way. */
async function galleryImportFile(): Promise<Result<never>> {
  return { ok: false, error: 'Not available in this build' }
}

// PetDex

/** Pets the PetDex tool already installed on this computer; empty when unknown. */
async function petdexListInstalled(): Promise<PetdexInstalled[]> {
  try {
    const res = await appFetch(`${API}/petdex/installed`)
    if (!res.ok) return []
    const body = (await res.json()) as { pets?: PetdexInstalled[] }
    return Array.isArray(body?.pets) ? body.pets : []
  } catch {
    return []
  }
}

/** Get one pet: `remote` downloads it from petdex.dev, `local` reads the installed one. */
async function petdexImport(slug: string, source: 'local' | 'remote'): Promise<Result<PetdexPet>> {
  try {
    const res = await postJson('/petdex/import', { slug, source })
    const body = (await res.json().catch(() => null)) as (PetdexPet & { ok?: boolean; error?: string }) | null
    if (!res.ok || !body || body.ok !== true) {
      return { ok: false, error: body?.error || `Import failed (HTTP ${res.status})` }
    }
    return { ok: true, value: body }
  } catch (err) {
    return reason(err, 'Import failed')
  }
}

// Changes made here or in another window

/** The pet's appearance may have changed. */
function onGalleryActiveChanged(cb: (data: { packId: string }) => void): () => void {
  return onChange('settings', () => {
    void getMochiConfig().then((config) => {
      if (config) cb({ packId: resolveActivePackId(config) })
    })
  })
}

/** The active pack's colours may have changed. Only the cat has any. */
function onColorMapChanged(cb: (data: { packId: string; colorMap: ColorMap }) => void): () => void {
  return onChange('settings', () => {
    void getMochiConfig().then(async (config) => {
      if (!config) return
      const packId = resolveActivePackId(config)
      cb({ packId, colorMap: (await presetsGetColorMap(packId)) ?? {} })
    }).catch(() => {
      // Unreadable: the colours on screen stay.
    })
  })
}

function onGalleryPacksChanged(cb: () => void): () => void {
  return onChange('packs', cb)
}

export const api = {
  getMochiConfig,
  presetsGetColorMap,
  gallerySetColorMap,
  presetsLoadCustom,
  presetsSaveCustom,
  gallerySetActive,
  galleryListPacks,
  galleryGetPackDetail: resolvePackDetail,
  galleryReadPackFile,
  galleryDelete,
  gallerySaveSpritePack,
  gallerySavePack,
  galleryExport,
  galleryImportBundle,
  galleryImportFile,
  importSpriteFile,
  petdexListInstalled,
  petdexImport,
  onGalleryActiveChanged,
  onColorMapChanged,
  onGalleryPacksChanged,
}
