/**
 * PetDex pets. A pet is a sprite sheet and a `pet.json` that does not say which
 * row is which animation: that is fixed by convention. This module supplies the
 * convention as a start, and the person confirms it in the sprite importer.
 */
import { i18nT } from './host/i18n'

export const PETDEX_FRAME_W = 192
export const PETDEX_FRAME_H = 208

/** One rate for the whole pack; the importer lets the person change it. */
export const PETDEX_FPS = 8

export interface PetdexRow {
  index: number
  id: string
  frames: number
}

/** The order of the rows, and how many of their columns are drawn. */
export const PETDEX_ROWS: readonly PetdexRow[] = [
  { index: 0, id: 'idle', frames: 6 },
  { index: 1, id: 'running-right', frames: 8 },
  { index: 2, id: 'running-left', frames: 8 },
  { index: 3, id: 'waving', frames: 4 },
  { index: 4, id: 'jumping', frames: 5 },
  { index: 5, id: 'failed', frames: 8 },
  { index: 6, id: 'waiting', frames: 6 },
  { index: 7, id: 'running', frames: 6 },
  { index: 8, id: 'review', frames: 6 },
]

/**
 * The row each of Mochi's animations starts from. `running-left` is left out:
 * the pet mirrors `running-right` to walk the other way.
 */
export const PETDEX_SLOT_ROWS: Readonly<Record<string, number>> = {
  idle: 0,
  walking: 1,
  thinking: 8,
  working: 7,
  error: 5,
  offline: 6,
  peeking: 3,
  peekThinking: 8,
  happy: 3,
  curious: 4,
  busy: 7,
  sleepy: 6,
  scared: 5,
}

export interface PetdexPet {
  slug: string
  meta: { id?: string; displayName?: string; description?: string; spritesheetPath?: string }
  imageMime: string
  imageBase64: string
  source: string
}

export interface PetdexInstalled {
  slug: string
  name: string
  description: string
}

export interface PetdexGrid {
  frameWidth: number
  frameHeight: number
  cols: number
  rows: number
  matchesConvention: boolean
}

/** The grid of a sheet, and whether it is the documented one. */
export function derivePetdexGrid(width: number, height: number): PetdexGrid {
  const evenCols = width > 0 && width % PETDEX_FRAME_W === 0
  const evenRows = height > 0 && height % PETDEX_FRAME_H === 0
  const cols = evenCols ? width / PETDEX_FRAME_W : 0
  const rows = evenRows ? height / PETDEX_FRAME_H : 0
  return {
    frameWidth: PETDEX_FRAME_W,
    frameHeight: PETDEX_FRAME_H,
    cols,
    rows,
    matchesConvention: evenCols && evenRows && cols >= 8 && rows >= PETDEX_ROWS.length,
  }
}

export function petdexImageUri(pet: PetdexPet): string {
  return `data:${pet.imageMime};base64,${pet.imageBase64}`
}

export interface SpritePrefill {
  name: string
  author: string
  description: string
  imageUri: string
  frameWidth: number
  frameHeight: number
  fps: number
  /** Animation to row. */
  rowAssignments: Record<string, number>
}

/**
 * What the sprite importer starts from. A sheet with another grid gets no frame
 * size and no rows, because rows from a wrong grid would show the wrong art.
 */
export function petdexPrefill(pet: PetdexPet, width: number, height: number): SpritePrefill {
  const grid = derivePetdexGrid(width, height)
  const name = pet.meta.displayName || pet.meta.id || pet.slug
  const base: SpritePrefill = {
    name,
    author: 'petdex.dev',
    description: pet.meta.description || i18nT('apps.mochi.petdex.imported_desc', { slug: pet.slug }),
    imageUri: petdexImageUri(pet),
    frameWidth: grid.frameWidth,
    frameHeight: grid.frameHeight,
    fps: PETDEX_FPS,
    rowAssignments: {},
  }
  if (!grid.matchesConvention) {
    return { ...base, frameWidth: 0, frameHeight: 0 }
  }
  const rowAssignments: Record<string, number> = {}
  for (const [slot, row] of Object.entries(PETDEX_SLOT_ROWS)) {
    if (row < grid.rows) rowAssignments[slot] = row
  }
  return { ...base, rowAssignments }
}
