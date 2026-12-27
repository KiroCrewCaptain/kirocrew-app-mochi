/**
 * An appearance pack with its art, in the shape every window draws from: a
 * stored manifest names files, and here each slot carries the file's content.
 */
import { builtinPackDetail } from './builtinPacks'
import type { InlineAnimation, PackDetail } from './builtinPacks'
import { appFetch } from './host/appFetch'
import type { PackManifest } from './shared/appearanceTypes'

const SPRITE_MIME: Record<string, string> = {
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
}

export function packFileUrl(packId: string, filename: string): string {
  return `/api/apps/mochi/packs/${encodeURIComponent(packId)}/file/${encodeURIComponent(filename)}`
}

function extension(filename: string): string {
  return filename.split('.').pop()?.toLowerCase() ?? ''
}

export function packFileFormat(filename: string): InlineAnimation['format'] {
  const ext = extension(filename)
  if (ext === 'json') return 'lottie'
  return ext in SPRITE_MIME ? 'sprite' : 'svg'
}

/** Bytes as base64, in chunks so a large sheet stays within the argument limit. */
export function toBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return btoa(binary)
}

/** Text for an SVG or a Lottie clip, a `data:` URI for a sprite sheet. */
export async function packFileContent(res: Response, filename: string): Promise<string> {
  if (packFileFormat(filename) !== 'sprite') return res.text()
  return `data:${SPRITE_MIME[extension(filename)]};base64,${toBase64(await res.arrayBuffer())}`
}

/** The slots the pack names a file for whose art could not be read. */
export function unreadSlots(detail: Pick<PackDetail, 'states' | 'moods' | 'animations'>): string[] {
  const named = Object.entries({ ...detail.states, ...detail.moods })
  return named.filter(([slot, filename]) => filename && !(slot in detail.animations)).map(([slot]) => slot)
}

/** `null` when the pack has no readable manifest. */
export async function resolvePackDetail(packId: string): Promise<PackDetail | null> {
  const builtin = builtinPackDetail(packId)
  if (builtin !== null) return builtin
  const res = await appFetch(`/api/apps/mochi/packs/${encodeURIComponent(packId)}`)
  const manifest = res.ok ? ((await res.json()) as PackManifest | null) : null
  if (!manifest) return null
  const slots = { ...manifest.states, ...manifest.moods } as unknown as Record<string, string>
  const animations: Record<string, InlineAnimation> = {}
  await Promise.all(
    Object.entries(slots).map(async ([slot, filename]) => {
      if (typeof filename !== 'string' || filename === '') return
      try {
        const file = await appFetch(packFileUrl(packId, filename))
        if (!file.ok) return
        animations[slot] = {
          content: await packFileContent(file, filename),
          format: packFileFormat(filename),
        }
      } catch {
        // One unreadable slot must not blank the whole pack.
      }
    }),
  )
  return { ...manifest, animations }
}
