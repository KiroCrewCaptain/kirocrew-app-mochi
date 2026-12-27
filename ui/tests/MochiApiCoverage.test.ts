/** The calls behind the windows: what each sends, answers and announces. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const storedSettings: Record<string, unknown> = {
  petName: 'Mochi',
  colorMaps: {} as Record<string, unknown>,
  customPresets: [] as unknown[],
}

const getSettings = vi.fn(async (): Promise<Record<string, unknown>> => storedSettings)
const updateSettings = vi.fn(async (patch: Record<string, unknown>) => ({ ...storedSettings, ...patch }))

vi.mock('../src/api', () => ({
  getSettings: () => getSettings(),
  updateSettings: (patch: Record<string, unknown>) => updateSettings(patch),
}))

interface FetchReply {
  ok?: boolean
  status?: number
  json?: unknown
  jsonThrows?: boolean
  text?: string
  bytes?: number[]
  blob?: Blob
}

function makeResponse(r: FetchReply): Response {
  return {
    ok: r.ok ?? true,
    status: r.status ?? (r.ok === false ? 500 : 200),
    text: async () => r.text ?? '',
    json: async () => {
      if (r.jsonThrows === true) throw new SyntaxError('not json')
      return r.json ?? {}
    },
    arrayBuffer: async () => new Uint8Array(r.bytes ?? []).buffer,
    blob: async () => r.blob ?? new Blob(['bundle']),
  } as unknown as Response
}

type Route = FetchReply | 'reject'

function stubFetch(next: Route | ((url: string) => Route)) {
  const calls: { url: string; init?: RequestInit }[] = []
  const fn = vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, init })
    const r = typeof next === 'function' ? next(url) : next
    if (r === 'reject') throw new TypeError('network down')
    return makeResponse(r)
  })
  vi.stubGlobal('fetch', fn)
  return { fn, calls }
}

function bodyOf(call: { init?: RequestInit }): Record<string, unknown> {
  return JSON.parse(String(call.init?.body ?? '{}')) as Record<string, unknown>
}

interface DomHarness {
  gesture: 'change' | 'cancel' | 'none'
  files: File[]
  anchors: HTMLAnchorElement[]
  anchorClicks: string[]
  inputs: HTMLInputElement[]
}

function setFiles(input: HTMLInputElement, files: File[]): void {
  Object.defineProperty(input, 'files', {
    configurable: true,
    value: { length: files.length, 0: files[0], item: (i: number) => files[i] ?? null },
  })
}

function installDomHarness(): DomHarness {
  const h: DomHarness = {
    gesture: 'change',
    files: [],
    anchors: [],
    anchorClicks: [],
    inputs: [],
  }
  const create = document.createElement.bind(document)
  vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => {
    const el = create(tag)
    if (tag === 'a') {
      const anchor = el as HTMLAnchorElement
      h.anchors.push(anchor)
      anchor.click = () => {
        h.anchorClicks.push(anchor.download)
      }
    }
    if (tag === 'input') {
      const input = el as HTMLInputElement
      h.inputs.push(input)
      input.click = () => {
        if (h.gesture === 'none') return
        if (h.gesture === 'cancel') {
          input.dispatchEvent(new Event('cancel'))
          return
        }
        setFiles(input, h.files)
        input.dispatchEvent(new Event('change'))
      }
    }
    return el
  }) as typeof document.createElement)
  return h
}

async function loadSeam() {
  vi.resetModules()
  return await import('../src/mochiApi')
}

/** A desktop window's bridge that records what is broadcast. */
function installBridge() {
  const broadcast = vi.fn()
  ;(window as unknown as { kirocrewDesktopWindow?: unknown }).kirocrewDesktopWindow = { level: 2, broadcast }
  return broadcast
}

beforeEach(() => {
  vi.clearAllMocks()
  const url = URL as unknown as Record<string, unknown>
  url.createObjectURL = vi.fn(() => 'blob:mochi-export')
  url.revokeObjectURL = vi.fn()
})

afterEach(() => {
  delete (window as unknown as { kirocrewDesktopWindow?: unknown }).kirocrewDesktopWindow
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('binary reads', () => {
  it('returns base64 for one file inside a pack', async () => {
    const { calls } = stubFetch({ bytes: [72, 105] })
    const seam = await loadSeam()

    expect(await seam.api.galleryReadPackFile('p1', 'idle.png')).toBe('SGk=')
    expect(calls[0].url).toBe('/api/apps/mochi/packs/p1/file/idle.png')
  })

  it('returns null for a missing pack file', async () => {
    stubFetch({ ok: false, status: 404 })
    const seam = await loadSeam()

    expect(await seam.api.galleryReadPackFile('p1', 'nope.png')).toBeNull()
  })

  it('returns null when the pack file read throws', async () => {
    stubFetch('reject')
    const seam = await loadSeam()

    expect(await seam.api.galleryReadPackFile('p1', 'idle.png')).toBeNull()
  })
})

describe('petdex import', () => {
  it('lists the pets the CLI already installed', async () => {
    const { calls } = stubFetch({ json: { pets: [{ slug: 'fox' }] } })
    const seam = await loadSeam()

    expect(await seam.api.petdexListInstalled()).toEqual([{ slug: 'fox' }])
    expect(calls[0].url).toBe('/api/apps/mochi/petdex/installed')
  })

  it('drives the list with an empty array when the body carries no pets', async () => {
    stubFetch({ json: { pets: 'not-an-array' } })
    const seam = await loadSeam()

    expect(await seam.api.petdexListInstalled()).toEqual([])
  })

  it('never throws out of the installed list', async () => {
    stubFetch((url) => (url.includes('installed') ? 'reject' : {}))
    const seam = await loadSeam()

    expect(await seam.api.petdexListInstalled()).toEqual([])
  })

  it('drives the list with an empty array when the route fails', async () => {
    stubFetch({ ok: false, status: 403 })
    const seam = await loadSeam()

    expect(await seam.api.petdexListInstalled()).toEqual([])
  })

  it('returns the obtained pet on success', async () => {
    const { calls } = stubFetch({ json: { ok: true, slug: 'fox', frames: 9 } })
    const seam = await loadSeam()

    const result = await seam.api.petdexImport('fox', 'remote')

    expect(calls[0].url).toBe('/api/apps/mochi/petdex/import')
    expect(bodyOf(calls[0])).toEqual({ slug: 'fox', source: 'remote' })
    expect(result).toMatchObject({ ok: true, value: { slug: 'fox' } })
  })

  it("reports the backend's own reason when the import is refused", async () => {
    stubFetch({ ok: false, status: 502, json: { error: 'petdex unreachable' } })
    const seam = await loadSeam()

    expect(await seam.api.petdexImport('fox', 'remote')).toEqual({
      ok: false,
      error: 'petdex unreachable',
    })
  })

  it('falls back to the status when a refusal carries no reason', async () => {
    stubFetch({ ok: false, status: 418, json: {} })
    const seam = await loadSeam()

    expect(await seam.api.petdexImport('fox', 'local')).toEqual({
      ok: false,
      error: 'Import failed (HTTP 418)',
    })
  })

  it('treats a 200 that never confirms ok as a failure', async () => {
    stubFetch({ json: { slug: 'fox' } })
    const seam = await loadSeam()

    expect(await seam.api.petdexImport('fox', 'local')).toMatchObject({ ok: false })
  })

  it("reports a thrown error's message rather than escaping the button", async () => {
    stubFetch('reject')
    const seam = await loadSeam()

    expect(await seam.api.petdexImport('fox', 'remote')).toEqual({
      ok: false,
      error: 'network down',
    })
  })

  it('survives a body that is not JSON at all', async () => {
    stubFetch({ ok: false, status: 502, jsonThrows: true })
    const seam = await loadSeam()

    expect(await seam.api.petdexImport('fox', 'remote')).toEqual({
      ok: false,
      error: 'Import failed (HTTP 502)',
    })
  })
})

describe('pack export', () => {
  it('downloads the bundle under its pack id and revokes the blob URL after', async () => {
    vi.useFakeTimers()
    const dom = installDomHarness()
    const { calls } = stubFetch({ blob: new Blob(['zip-bytes']) })
    const seam = await loadSeam()

    const result = await seam.api.galleryExport('my pack')

    expect(result).toEqual({ ok: true, value: null })
    expect(calls[0].url).toBe('/api/apps/mochi/packs/my%20pack/export')
    expect(dom.anchorClicks).toEqual(['my pack.mochipack.zip'])
    const url = URL as unknown as { revokeObjectURL: ReturnType<typeof vi.fn> }
    expect(url.revokeObjectURL).not.toHaveBeenCalled()
    vi.advanceTimersByTime(60_000)
    expect(url.revokeObjectURL).toHaveBeenCalledWith('blob:mochi-export')
  })

  it("reports the backend's reason when the export is refused", async () => {
    installDomHarness()
    stubFetch({ ok: false, status: 500, json: { error: 'pack is locked' } })
    const seam = await loadSeam()

    expect(await seam.api.galleryExport('p1')).toEqual({ ok: false, error: 'pack is locked' })
  })

  it('falls back to the status when the refusal body is not JSON', async () => {
    installDomHarness()
    stubFetch({ ok: false, status: 503, jsonThrows: true })
    const seam = await loadSeam()

    expect(await seam.api.galleryExport('p1')).toEqual({ ok: false, error: 'Export failed (503)' })
  })

  it('reports a thrown error rather than resolving nothing', async () => {
    installDomHarness()
    stubFetch('reject')
    const seam = await loadSeam()

    expect(await seam.api.galleryExport('p1')).toEqual({ ok: false, error: 'network down' })
  })
})

describe('bundle import', () => {
  it('posts the picked file as a zip body and returns the stored meta', async () => {
    const dom = installDomHarness()
    dom.files = [new File(['zip'], 'pack.mochipack.zip', { type: 'application/zip' })]
    const { calls } = stubFetch({ json: { meta: { id: 'imported', name: 'Imported' } } })
    const seam = await loadSeam()

    const result = await seam.api.galleryImportBundle()

    expect(calls[0].url).toBe('/api/apps/mochi/packs/import')
    expect(calls[0].init?.method).toBe('POST')
    expect(calls[0].init?.body).toBe(dom.files[0])
    expect(result).toEqual({ ok: true, value: { id: 'imported', name: 'Imported' } })
  })

  it('resolves null when the user picks nothing, so the button un-busies', async () => {
    const dom = installDomHarness()
    dom.files = []
    const { fn } = stubFetch({})
    const seam = await loadSeam()

    expect(await seam.api.galleryImportBundle()).toBeNull()
    expect(fn).not.toHaveBeenCalled()
  })

  it('reports a reason when the bundle is rejected', async () => {
    const dom = installDomHarness()
    dom.files = [new File(['zip'], 'pack.zip', { type: 'application/zip' })]
    stubFetch({ ok: false, status: 400, json: { error: 'not a pack' } })
    const seam = await loadSeam()

    expect(await seam.api.galleryImportBundle()).toEqual({ ok: false, error: 'not a pack' })
  })

  it('reports a reason when a 200 comes back with no meta', async () => {
    const dom = installDomHarness()
    dom.files = [new File(['zip'], 'pack.zip', { type: 'application/zip' })]
    stubFetch({ json: {} })
    const seam = await loadSeam()

    expect(await seam.api.galleryImportBundle()).toMatchObject({ ok: false })
  })

  it('falls back to the status when the refusal body is not JSON', async () => {
    const dom = installDomHarness()
    dom.files = [new File(['zip'], 'pack.zip', { type: 'application/zip' })]
    stubFetch({ ok: false, status: 413, jsonThrows: true })
    const seam = await loadSeam()

    expect(await seam.api.galleryImportBundle()).toEqual({
      ok: false,
      error: 'Import failed (413)',
    })
  })
})

describe('sprite import', () => {
  it("carries the file's REAL mime, not a hard-coded png", async () => {
    const dom = installDomHarness()
    dom.files = [new File([new Uint8Array([1, 2, 3])], 'sheet.webp', { type: 'image/webp' })]
    const seam = await loadSeam()

    expect(await seam.api.importSpriteFile()).toEqual({
      ok: true,
      value: { content: 'AQID', mime: 'image/webp' },
    })
  })

  it('resolves on cancel, because the importer awaits it', async () => {
    const dom = installDomHarness()
    dom.gesture = 'cancel'
    const seam = await loadSeam()

    expect(await seam.api.importSpriteFile()).toBeNull()
  })

  it('resolves null when the dialog closes with no file selected', async () => {
    const dom = installDomHarness()
    dom.files = []
    const seam = await loadSeam()

    expect(await seam.api.importSpriteFile()).toBeNull()
  })

  it('leaves no transient input behind in the document', async () => {
    const dom = installDomHarness()
    dom.files = [new File([new Uint8Array([1])], 'sheet.png', { type: 'image/png' })]
    const seam = await loadSeam()

    await seam.api.importSpriteFile()

    expect(document.querySelectorAll('input[type="file"]')).toHaveLength(0)
  })

  it('settles once: a late cancel after a pick cannot re-resolve', async () => {
    const dom = installDomHarness()
    dom.files = [new File([new Uint8Array([9])], 'sheet.png', { type: 'image/png' })]
    const seam = await loadSeam()

    const first = await seam.api.importSpriteFile()
    expect(() => dom.inputs[0].dispatchEvent(new Event('cancel'))).not.toThrow()
    expect(first).toMatchObject({ ok: true })
  })
})

describe('pack authoring', () => {
  it('saves per-slot content and returns the stored meta', async () => {
    const { calls } = stubFetch({ json: { meta: { id: 'edited' } } })
    const seam = await loadSeam()

    const result = await seam.api.gallerySavePack({ id: 'edited', states: {} })

    expect(calls[0].url).toBe('/api/apps/mochi/packs/content')
    expect(bodyOf(calls[0])).toMatchObject({ id: 'edited' })
    expect(result).toEqual({ ok: true, value: { id: 'edited' } })
  })

  it('reports a reason when the save is refused', async () => {
    stubFetch({ ok: false, status: 409, json: { error: 'name taken' } })
    const seam = await loadSeam()

    expect(await seam.api.gallerySavePack({})).toEqual({ ok: false, error: 'name taken' })
  })

  it('falls back to the status when a save answers 200 with no meta', async () => {
    stubFetch({ json: {} })
    const seam = await loadSeam()

    expect(await seam.api.gallerySavePack({})).toEqual({ ok: false, error: 'Save failed (200)' })
  })

  it('reports a thrown save error', async () => {
    stubFetch('reject')
    const seam = await loadSeam()

    expect(await seam.api.gallerySavePack({})).toEqual({ ok: false, error: 'network down' })
  })

  it('falls back to the status when the refusal body is not JSON', async () => {
    stubFetch({ ok: false, status: 507, jsonThrows: true })
    const seam = await loadSeam()

    expect(await seam.api.gallerySavePack({})).toEqual({ ok: false, error: 'Save failed (507)' })
  })

  it("reports a reason for the authoring paths a page cannot do at all", async () => {
    const seam = await loadSeam()

    expect(await seam.api.galleryImportFile()).toEqual({
      ok: false,
      error: 'Not available in this build',
    })
  })
})

describe('colour maps and presets', () => {
  it("persists one pack's colour map without clobbering the others", async () => {
    getSettings.mockResolvedValueOnce({
      ...storedSettings,
      colorMaps: { other: { body: '#111' } },
    })
    const seam = await loadSeam()

    await seam.api.gallerySetColorMap('p1', { body: '#fff' })

    expect(updateSettings).toHaveBeenCalledWith({
      colorMaps: { other: { body: '#111' }, p1: { body: '#fff' } },
    })
  })

  it('writes no colours when the ones of the other packs cannot be read', async () => {
    const broadcast = installBridge()
    getSettings.mockRejectedValueOnce(new Error('settings down'))
    const seam = await loadSeam()

    await expect(seam.api.gallerySetColorMap('p1', { body: '#fff' })).rejects.toThrow('settings down')
    expect(updateSettings).not.toHaveBeenCalled()
    expect(broadcast).not.toHaveBeenCalled()
  })

  it('round-trips the custom cat presets', async () => {
    getSettings.mockResolvedValueOnce({ ...storedSettings, customPresets: [{ id: 'dusk' }] })
    const seam = await loadSeam()

    expect(await seam.api.presetsLoadCustom()).toEqual([{ id: 'dusk' }])
    await seam.api.presetsSaveCustom([{ id: 'dawn' }] as never)
    expect(updateSettings).toHaveBeenCalledWith({ customPresets: [{ id: 'dawn' }] })
  })

  it('tells presets that cannot be read from there being none', async () => {
    getSettings.mockRejectedValue(new Error('settings down'))
    const seam = await loadSeam()

    await expect(seam.api.presetsLoadCustom()).rejects.toThrow('settings down')
    await expect(seam.api.presetsGetColorMap('default-mochi')).rejects.toThrow('settings down')
    getSettings.mockResolvedValue(storedSettings)
  })
})

describe('pack detail', () => {
  const manifest = (states: Record<string, string>, moods: Record<string, string> = {}) => (url: string): Route =>
    url.endsWith('/packs/p1') ? { json: { meta: { id: 'p1' }, states, moods } }
      : url.includes('missing') ? { ok: false }
        : { text: `<svg data-from="${url}" />`, bytes: [72, 105] }

  it('carries the content of each slot, not its file name', async () => {
    stubFetch(manifest({ idle: 'idle.svg' }, { happy: 'happy.json' }))
    const seam = await loadSeam()

    const detail = await seam.api.galleryGetPackDetail('p1')
    expect(detail?.animations.idle.content).toContain('/packs/p1/file/idle.svg')
    expect(detail?.animations.idle.format).toBe('svg')
    expect(detail?.animations.happy.format).toBe('lottie')
  })

  it('reads a sprite sheet as a data URI of its own type', async () => {
    stubFetch(manifest({ idle: 'sheet.webp' }))
    const seam = await loadSeam()

    const detail = await seam.api.galleryGetPackDetail('p1')
    expect(detail?.animations.idle).toEqual({ content: 'data:image/webp;base64,SGk=', format: 'sprite' })
  })

  it('keeps the rest of the pack when one slot is unreadable', async () => {
    stubFetch(manifest({ idle: 'idle.svg', walking: 'missing.svg' }))
    const seam = await loadSeam()

    const detail = await seam.api.galleryGetPackDetail('p1')
    expect(detail?.animations.idle).toBeDefined()
    expect(detail?.animations.walking).toBeUndefined()
  })

  it('answers null for a missing pack', async () => {
    stubFetch({ ok: false, status: 404 })
    const seam = await loadSeam()

    expect(await seam.api.galleryGetPackDetail('nope')).toBeNull()
  })

  it('serves a built-in pack from the bundle, every slot filled, with no request', async () => {
    const { fn } = stubFetch({})
    const seam = await loadSeam()

    const detail = await seam.api.galleryGetPackDetail('default-mochi')
    for (const slot of ['idle', 'walking', 'thinking', 'working', 'error', 'offline', 'peeking', 'peekThinking']) {
      expect(detail?.animations[slot]?.content).toContain('<svg')
    }
    expect(fn).not.toHaveBeenCalled()
  })
})

describe('pack list', () => {
  it('puts the built-in packs first and never lists one twice', async () => {
    stubFetch({ json: { packs: [{ id: 'default-mochi' }, { id: 'mine' }] } })
    const seam = await loadSeam()

    const packs = await seam.api.galleryListPacks()
    expect(packs.map((p) => p.id)).toEqual(['default-mochi', 'kiro-ghost', 'mine'])
    expect(packs[0].type).toBe('built-in')
  })

  it('still lists the built-in packs when the route fails', async () => {
    stubFetch({ ok: false, status: 503 })
    const seam = await loadSeam()

    expect((await seam.api.galleryListPacks()).map((p) => p.id)).toEqual(['default-mochi', 'kiro-ghost'])
  })
})

describe('choosing a pack', () => {
  it('writes the one key and confirms it was stored', async () => {
    const { calls } = stubFetch({ json: { activeAppearance: 'p1' } })
    const seam = await loadSeam()

    expect(await seam.api.gallerySetActive('p1')).toEqual({ ok: true, value: null })
    expect(calls[0].url).toBe('/api/apps/mochi/settings')
    expect(bodyOf(calls[0])).toEqual({ activeAppearance: 'p1' })
  })

  it('reports a refused write and one that did not stick', async () => {
    stubFetch({ ok: false, status: 403 })
    const refused = await loadSeam()
    expect(await refused.api.gallerySetActive('p1')).toEqual({
      ok: false, error: 'could not apply the appearance (403)',
    })

    stubFetch({ json: { activeAppearance: 'other' } })
    const reverted = await loadSeam()
    expect(await reverted.api.gallerySetActive('p1')).toEqual({
      ok: false, error: 'the appearance did not stick \u2014 stored value is other',
    })
  })
})

describe('deleting a pack and saving a sheet', () => {
  it('deletes by id and reports a refusal', async () => {
    const { calls } = stubFetch({ json: { ok: true } })
    const seam = await loadSeam()
    expect(await seam.api.galleryDelete('my pack')).toEqual({ ok: true, value: null })
    expect(calls[0]).toMatchObject({ url: '/api/apps/mochi/packs/my%20pack', init: { method: 'DELETE' } })

    stubFetch({ ok: false, status: 403 })
    expect(await seam.api.galleryDelete('p1')).toEqual({ ok: false, error: 'Delete failed' })
  })

  it('saves a sheet and returns its id, or the reason it was refused', async () => {
    const { calls } = stubFetch({ json: { ok: true, packId: 'new' } })
    const seam = await loadSeam()
    expect(await seam.api.gallerySaveSpritePack({ name: 'Fox' })).toEqual({ ok: true, packId: 'new' })
    expect(calls[0].url).toBe('/api/apps/mochi/packs')

    stubFetch({ ok: false, status: 400, json: { error: 'sheet too tall' } })
    expect(await seam.api.gallerySaveSpritePack({})).toEqual({ ok: false, error: 'sheet too tall' })
    stubFetch({ ok: false, status: 507, jsonThrows: true })
    expect(await seam.api.gallerySaveSpritePack({})).toEqual({ ok: false, error: 'save failed (507)' })
  })
})

describe('the colours of the cat', () => {
  it("prefers the pack's own map, then the chosen preset", async () => {
    const seam = await loadSeam()
    getSettings.mockResolvedValueOnce({ ...storedSettings, colorMaps: { 'default-mochi': { '#F9A85F': '#000000' } } })
    expect(await seam.api.presetsGetColorMap('default-mochi')).toEqual({ '#F9A85F': '#000000' })

    getSettings.mockResolvedValueOnce({ ...storedSettings, catPreset: 'black' })
    expect((await seam.api.presetsGetColorMap('default-mochi'))?.['#F9A85F']).toBe('#2A2A2A')

    getSettings.mockResolvedValueOnce({ ...storedSettings, catPreset: null })
    expect(await seam.api.presetsGetColorMap('default-mochi')).toBeUndefined()
  })
})

describe('changes other windows must see', () => {
  const settle = () => new Promise((r) => setTimeout(r, 0))

  it('tells this window and the others that the appearance changed', async () => {
    const broadcast = installBridge()
    stubFetch({ json: { activeAppearance: 'kiro-ghost' } })
    getSettings.mockResolvedValue({ ...storedSettings, activeAppearance: 'kiro-ghost' })
    const seam = await loadSeam()
    const active = vi.fn()
    const colours = vi.fn()
    seam.api.onGalleryActiveChanged(active)
    seam.api.onColorMapChanged(colours)

    await seam.api.gallerySetActive('kiro-ghost')
    await settle()
    expect(broadcast).toHaveBeenCalledExactlyOnceWith({ changed: 'settings' })
    expect(active).toHaveBeenCalledExactlyOnceWith({ packId: 'kiro-ghost' })
    expect(colours).toHaveBeenCalledExactlyOnceWith({ packId: 'kiro-ghost', colorMap: {} })
  })

  it('announces a recolour, a stored pack, an import and a delete', async () => {
    const broadcast = installBridge()
    const dom = installDomHarness()
    dom.files = [new File(['zip'], 'pack.zip')]
    stubFetch({ json: { ok: true, packId: 'p1', meta: { id: 'p1' } } })
    const seam = await loadSeam()
    const packs = vi.fn()
    const off = seam.api.onGalleryPacksChanged(packs)

    await seam.api.gallerySetColorMap('default-mochi', {})
    expect(broadcast.mock.calls).toEqual([[{ changed: 'settings' }]])
    broadcast.mockClear()
    await seam.api.gallerySavePack({})
    await seam.api.gallerySaveSpritePack({})
    await seam.api.galleryImportBundle()
    expect(broadcast.mock.calls).toEqual([[{ changed: 'packs' }], [{ changed: 'packs' }], [{ changed: 'packs' }]])
    broadcast.mockClear()
    await seam.api.galleryDelete('p1')
    expect(broadcast.mock.calls).toEqual([[{ changed: 'packs' }], [{ changed: 'settings' }]])
    expect(packs).toHaveBeenCalledTimes(4)

    off()
    await seam.api.gallerySavePack({})
    expect(packs).toHaveBeenCalledTimes(4)
  })

  it('announces nothing for a write that was refused', async () => {
    const broadcast = installBridge()
    stubFetch({ ok: false, status: 403, json: {} })
    const seam = await loadSeam()

    await seam.api.gallerySetActive('p1')
    await seam.api.gallerySavePack({})
    await seam.api.gallerySaveSpritePack({})
    await seam.api.galleryDelete('p1')
    expect(broadcast).not.toHaveBeenCalled()
  })
})
