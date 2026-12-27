/**
 * The player requests the images and fonts a Lottie document names, and an
 * imported pack's document is someone else's. A document is drawn only when every
 * one of them is provably inline.
 */
/** An embedded asset says `e: 1` and holds a `data:` URI; a nested layer list fetches nothing. */
function assetIsRemote(entry: unknown): boolean {
  if (!entry || typeof entry !== 'object') return false
  const a = entry as Record<string, unknown>
  if (Array.isArray(a.layers) && a.p === undefined && a.u === undefined) return false
  if (a.p === undefined && a.u === undefined) return false
  if (typeof a.u === 'string' && a.u !== '') return true
  if (a.e !== 1) return true
  return typeof a.p !== 'string' || !a.p.startsWith('data:')
}

/** The values the player reads as a font already on the computer. */
function fontOriginIsLocal(value: unknown): boolean {
  return value === undefined || value === null || value === '' || value === 'n' || value === 0
}

function fontIsRemote(entry: unknown): boolean {
  if (!entry || typeof entry !== 'object') return false
  const f = entry as Record<string, unknown>
  if (f.fPath) return true
  if (!fontOriginIsLocal(f.fOrigin)) return true
  return !fontOriginIsLocal(f.origin)
}

/** Whether drawing this document would make the player request something. */
export function referencesRemoteAsset(doc: unknown): boolean {
  if (!doc || typeof doc !== 'object') return false
  const d = doc as Record<string, unknown>
  if (Array.isArray(d.assets) && d.assets.some(assetIsRemote)) return true
  const fonts = d.fonts
  if (fonts && typeof fonts === 'object') {
    const list = (fonts as Record<string, unknown>).list
    if (Array.isArray(list) && list.some(fontIsRemote)) return true
  }
  return false
}
