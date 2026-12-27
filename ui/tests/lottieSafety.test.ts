/** Which Lottie documents would make the player request something. */
import { describe, expect, it } from 'vitest'

import { referencesRemoteAsset } from '../src/host/lottieSafety'
import parity from './fixtures/lottieRemoteAssetCases.json'

const doc = (over: Record<string, unknown> = {}) => ({
  v: '5.7.4',
  fr: 24,
  ip: 0,
  op: 48,
  layers: [],
  ...over,
})

const withFont = (entry: Record<string, unknown>) => doc({ fonts: { list: [entry] } })

const CSS_BREAKOUT = '") } </style><style>body{display:none}'

describe('a clip that fetches nothing', () => {
  it('allows a pure vector document', () => {
    expect(referencesRemoteAsset(doc())).toBe(false)
  })

  it('allows an empty assets array', () => {
    expect(referencesRemoteAsset(doc({ assets: [] }))).toBe(false)
  })

  it('allows a genuinely embedded image', () => {
    expect(
      referencesRemoteAsset(
        doc({ assets: [{ id: 'i0', w: 8, h: 8, e: 1, p: 'data:image/png;base64,iVBORw0=' }] }),
      ),
    ).toBe(false)
  })

  it('allows a precomp asset, which is nested layers rather than a file', () => {
    expect(referencesRemoteAsset(doc({ assets: [{ id: 'comp_0', layers: [{ ty: 4 }] }] }))).toBe(false)
  })

  it('allows a font the document only NAMES', () => {
    expect(
      referencesRemoteAsset(doc({ fonts: { list: [{ fFamily: 'Arial', fName: 'Arial', origin: 0 }] } })),
    ).toBe(false)
  })

  it('allows every shape of local font entry the player recognises', () => {
    for (const local of [
      { fFamily: 'Arial' },
      { fFamily: 'Arial', fOrigin: 'n' },
      { fFamily: 'Arial', fOrigin: '' },
      { fFamily: 'Arial', fOrigin: 'n', origin: 0 },
      { fFamily: 'Arial', fPath: '' },
      { fFamily: 'Arial', origin: 0 },
    ]) {
      expect(referencesRemoteAsset(withFont(local))).toBe(false)
    }
  })
})

describe('a clip that would issue a request', () => {
  it('refuses an external image asset', () => {
    expect(
      referencesRemoteAsset(
        doc({ assets: [{ id: 'i0', w: 1, h: 1, u: 'https://attacker.example/', p: 'pixel.png', e: 0 }] }),
      ),
    ).toBe(true)
  })

  it('refuses a relative path asset', () => {
    expect(referencesRemoteAsset(doc({ assets: [{ id: 'i0', u: 'images/', p: 'img_0.png' }] }))).toBe(true)
  })

  it('refuses an asset that claims to be embedded but carries a path', () => {
    expect(referencesRemoteAsset(doc({ assets: [{ id: 'i0', e: 1, p: 'img_0.png' }] }))).toBe(true)
  })

  it('refuses an asset with no embedded marker at all', () => {
    expect(referencesRemoteAsset(doc({ assets: [{ id: 'i0', p: 'data:image/png;base64,iVBORw0=' }] }))).toBe(true)
  })

  it('refuses a `u` prefix even when `p` is a data URI', () => {
    expect(
      referencesRemoteAsset(
        doc({ assets: [{ id: 'i0', e: 1, u: 'https://attacker.example/', p: 'data:image/png;base64,iVBORw0=' }] }),
      ),
    ).toBe(true)
  })

  it('refuses a webfont by path', () => {
    expect(referencesRemoteAsset(doc({ fonts: { list: [{ fFamily: 'X', fPath: 'https://attacker.example/f.woff' }] } })))
      .toBe(true)
  })

  it('refuses a webfont by non-local origin', () => {
    expect(referencesRemoteAsset(doc({ fonts: { list: [{ fFamily: 'X', origin: 3 }] } }))).toBe(true)
  })

  it('refuses each numeric origin that names a remote service', () => {
    for (const origin of [1, 2, 3]) {
      expect(referencesRemoteAsset(withFont({ fFamily: 'X', origin }))).toBe(true)
    }
  })

  it('refuses a non-string `fPath` that the player still reads as a path', () => {
    for (const fPath of [{}, ['x'], 1, true, { toString: () => 'x' }]) {
      expect(referencesRemoteAsset(withFont({ fFamily: 'X', fPath }))).toBe(true)
    }
  })

  it('refuses the entry that would write attacker CSS into the dashboard document', () => {
    expect(referencesRemoteAsset(withFont({ fFamily: CSS_BREAKOUT, fOrigin: 'p', fPath: {} }))).toBe(true)
  })

  it('refuses each `fOrigin` string code that names a remote service', () => {
    expect(referencesRemoteAsset(withFont({ fFamily: 'X', fOrigin: 'g', fPath: '' }))).toBe(true)
    expect(referencesRemoteAsset(withFont({ fFamily: 'X', fOrigin: 't' }))).toBe(true)
    expect(referencesRemoteAsset(withFont({ fFamily: 'X', fOrigin: 'p' }))).toBe(true)
  })

  it('refuses an origin value it cannot place', () => {
    for (const entry of [
      { fOrigin: 'z' },
      { fOrigin: 3 },
      { fOrigin: {} },
      { fOrigin: [] },
      { fOrigin: true },
      { origin: 'p' },
      { origin: {} },
      { origin: true },
    ]) {
      expect(referencesRemoteAsset(withFont({ fFamily: 'X', ...entry }))).toBe(true)
    }
  })

  it('refuses when only ONE of several fonts is remote', () => {
    expect(
      referencesRemoteAsset(
        doc({
          fonts: {
            list: [
              { fFamily: 'Arial', fOrigin: 'n' },
              { fFamily: 'X', fOrigin: 'p', fPath: ['x'] },
            ],
          },
        }),
      ),
    ).toBe(true)
  })

  it('refuses when only ONE of several assets is remote', () => {
    expect(
      referencesRemoteAsset(
        doc({
          assets: [
            { id: 'i0', e: 1, p: 'data:image/png;base64,iVBORw0=' },
            { id: 'comp_0', layers: [] },
            { id: 'i1', u: 'https://attacker.example/', p: 'beacon.png' },
          ],
        }),
      ),
    ).toBe(true)
  })
})

describe('junk', () => {
  it('answers false for anything that is not a document', () => {
    for (const junk of [null, undefined, 42, 'nope', [], { assets: 'nope' }, { fonts: 'nope' }]) {
      expect(referencesRemoteAsset(junk)).toBe(false)
    }
  })

  it('ignores a non-object entry inside assets', () => {
    expect(referencesRemoteAsset(doc({ assets: [null, 'nope', 7] }))).toBe(false)
  })

  it('ignores a non-object entry inside the font list', () => {
    expect(referencesRemoteAsset(doc({ fonts: { list: [null, 'nope', 7] } }))).toBe(false)
  })
})

describe('parity with the import warning', () => {
  it.each(parity.cases.map((c) => [c.name, c.doc, c.remote] as const))('%s', (_name, doc, remote) => {
    expect(referencesRemoteAsset(doc)).toBe(remote)
  })
})
