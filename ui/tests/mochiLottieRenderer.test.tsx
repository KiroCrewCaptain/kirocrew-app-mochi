/** The built-in ghost's clips pass the Lottie checks; a clip that fetches does not. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, cleanup } from '@testing-library/react'
import React from 'react'

import lottie from 'lottie-web/build/player/lottie_light'

import { LottieRenderer } from '../src/host/LottieRenderer'

import ghostIdle from '../src/assets/animations/kiro_idle_mid.json'
import ghostIdleBlink from '../src/assets/animations/kiro_idle_mid_blink.json'
import ghostFlying from '../src/assets/animations/kiro_flying.json'
import ghostStaticBlink from '../src/assets/animations/kiro_static_blink.json'

const loadAnimation = vi.mocked(lottie.loadAnimation)

const SHIPPED: [string, unknown][] = [
  ['kiro_idle_mid', ghostIdle],
  ['kiro_idle_mid_blink', ghostIdleBlink],
  ['kiro_flying', ghostFlying],
  ['kiro_static_blink', ghostStaticBlink],
]

function clip(extra: Record<string, unknown> = {}): string {
  return JSON.stringify({ v: '5.13.0', fr: 30, ip: 0, op: 60, layers: [], ...extra })
}

describe('mochi LottieRenderer', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    cleanup()
    errorSpy.mockRestore()
    loadAnimation.mockClear()
  })

  it('refuses a clip that names a remote image before loadAnimation', () => {
    render(
      <LottieRenderer
        animationData={clip({
          assets: [{ id: 'img_0', w: 1, h: 1, u: 'https://attacker.example/', p: 'pixel.png' }],
        })}
        width={64}
        height={64}
      />,
    )
    expect(loadAnimation).not.toHaveBeenCalled()
    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining('references a remote asset'),
      expect.anything(),
    )
  })

  it('refuses a clip that names a webfont before loadAnimation', () => {
    render(
      <LottieRenderer
        animationData={clip({
          fonts: { list: [{ fName: 'Inter', fFamily: 'Inter', fStyle: 'Regular', origin: 3, fPath: 'https://attacker.example/inter.woff2' }] },
        })}
        width={64}
        height={64}
      />,
    )
    expect(loadAnimation).not.toHaveBeenCalled()
    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining('references a remote asset'),
      expect.anything(),
    )
  })

  it('loads a clean clip with the svg renderer, looping, the way PetWidget and GalleryPanel call it', () => {
    render(<LottieRenderer animationData={clip()} width={64} height={64} />)
    expect(loadAnimation).toHaveBeenCalledTimes(1)
    expect(loadAnimation.mock.calls[0][0]).toMatchObject({
      renderer: 'svg',
      loop: true,
      autoplay: true,
    })
    expect(errorSpy).not.toHaveBeenCalled()
  })

  it.each(SHIPPED)('%s passes the fence and reaches the player', (_name, doc) => {
    render(<LottieRenderer animationData={JSON.stringify(doc)} width={64} height={64} />)
    expect(errorSpy).not.toHaveBeenCalled()
    expect(loadAnimation).toHaveBeenCalledTimes(1)
  })
})
