/** Which of a pack's clips shows a state and a mood, in the form it is drawn from. */
import type { PetState } from './api'
import type { InlineAnimation, PackDetail } from './builtinPacks'
import { applySvgColorMap, type ColorMap } from './shared/colorCustomizer'

export type PetMood = 'neutral' | 'happy' | 'sleepy' | 'curious' | 'busy' | 'scared'

/** Raw SVG text as a data URI for `<img src>`, without its XML declaration. */
export function toDataUri(raw: string): string {
  return `data:image/svg+xml,${encodeURIComponent(raw.replace(/<\?xml[^?]*\?>\s*/, ''))}`
}

export interface AnimationSource {
  /** An SVG or a sprite sheet as a data URI, or a Lottie clip's JSON. */
  uri: string
  format: InlineAnimation['format']
}

export class AnimationResolver {
  private readonly animations: PackDetail['animations']
  private readonly colorMap: ColorMap | undefined
  private readonly drawn = new Map<string, AnimationSource>()

  /** *pack* must have an `idle` clip: it stands in for every slot left empty. */
  constructor(pack: Pick<PackDetail, 'animations'>, colorMap?: ColorMap) {
    this.animations = pack.animations
    this.colorMap = colorMap
  }

  hasPeek(): boolean {
    return 'peeking' in this.animations
  }

  /** A mood the pack draws comes before the state. */
  resolve(state: PetState, mood: PetMood = 'neutral'): AnimationSource {
    return this.source([mood, state])
  }

  /** At a screen edge: the pack's peek, or its plain clip. An error is shown as it is. */
  resolvePeek(state: PetState): AnimationSource {
    if (state === 'thinking' || state === 'working') return this.source(['peekThinking', 'thinking'])
    return this.source(state === 'error' ? ['error'] : ['peeking'])
  }

  private source(slots: string[]): AnimationSource {
    const slot = slots.find((s) => s in this.animations) ?? 'idle'
    let source = this.drawn.get(slot)
    if (!source) {
      const { content, format } = this.animations[slot]
      const svg = format === 'svg'
      source = { uri: svg ? toDataUri(this.colorMap ? applySvgColorMap(content, this.colorMap) : content) : content, format }
      this.drawn.set(slot, source)
    }
    return source
  }
}
