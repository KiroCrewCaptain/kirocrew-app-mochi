/** The pet's name and the pack it is drawn from, followed while they change. */
import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimationResolver } from '../animationResolver'
import { BUILTIN_MOCHI_ID, builtinPackDetail, DEFAULT_PET_NAME, resolveActivePackId, resolvePetName, type PackDetail } from '../builtinPacks'
import { onChange } from '../desktop/bridge'
import { colorMapOf, getMochiConfig } from '../mochiApi'
import { resolvePackDetail } from '../packDetail'
import type { ColorMap } from '../shared/colorCustomizer'
import type { SpriteConfig } from '../shared/appearanceTypes'

export interface Look {
  packId: string
  art: AnimationResolver
  sprite?: SpriteConfig
  /** The pack's art faces left. */
  flipX: boolean
}

function lookOf(packId: string, pack: PackDetail, colorMap?: ColorMap): Look {
  return {
    packId,
    art: new AnimationResolver(pack, colorMap),
    sprite: pack.sprite,
    flipX: (pack.flipX ?? pack.sprite?.flipX) === true,
  }
}

export function useLook(change: (apply: () => void) => void) {
  const [name, setName] = useState(DEFAULT_PET_NAME)
  const [look, setLook] = useState(() => lookOf(BUILTIN_MOCHI_ID, builtinPackDetail(BUILTIN_MOCHI_ID)!))
  const drawn = useRef('')
  const failed = useRef('')
  const reads = useRef(0)
  const changeRef = useRef(change)
  changeRef.current = change
  const lookRef = useRef(look)
  lookRef.current = look

  /** The look on screen stays when the settings or the pack cannot be read. */
  const reread = useCallback(async () => {
    const read = ++reads.current
    const config = await getMochiConfig()
    if (!config || read !== reads.current) return
    setName(resolvePetName(config))
    const packId = resolveActivePackId(config)
    // Only the cat can be recoloured.
    const colorMap = packId === BUILTIN_MOCHI_ID ? colorMapOf(config, packId) : undefined
    const wanted = JSON.stringify([packId, colorMap])
    if (wanted === drawn.current) return
    const pack = await resolvePackDetail(packId).catch(() => null)
    if (read !== reads.current) return
    if (!pack?.animations.idle?.content) {
      // Nothing on screen would say why the pet did not change.
      if (failed.current !== wanted) console.error('[mochi-pet] the chosen pack has no idle art to draw', packId)
      failed.current = wanted
      return
    }
    const apply = () => setLook(lookOf(packId, pack, colorMap))
    if (drawn.current && packId !== lookRef.current.packId) changeRef.current(apply)
    else apply()
    drawn.current = wanted
  }, [])

  useEffect(() => {
    void reread()
    const offs = [
      onChange('settings', () => void reread()),
      // The pack on screen may be the one that was edited.
      onChange('packs', () => {
        drawn.current = ''
        void reread()
      }),
    ]
    return () => {
      reads.current = -1
      for (const off of offs) off()
    }
  }, [reread])

  return { name, look, reread }
}
