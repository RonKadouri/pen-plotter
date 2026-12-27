import { CLIP_MARGIN, PRINTERS, type PrinterId } from '../../core/printers'
import type { Bounds, Paper, Profile } from '../../core/types'
import { drawingArea } from '../../geometry'

export interface SheetSize {
  readonly width: number
  readonly height: number
}

/** How long a side may be, mm. */
export const SHEET_LIMITS = { min: 20, max: 420 } as const

/** Millimetres. */
const PAPER_SIZES = {
  a6: { width: 105, height: 148 },
  a6Wide: { width: 148, height: 105 },
  a5: { width: 148, height: 210 },
  a5Wide: { width: 210, height: 148 },
} as const satisfies Readonly<Record<string, SheetSize>>

/** `full` is the largest sheet the pen can cover, so it depends on the printer. */
export type KnownSheetId = keyof typeof PAPER_SIZES | 'full'
export type SheetId = KnownSheetId | 'custom'

export const SHEET_IDS: readonly SheetId[] = ['a6', 'a6Wide', 'a5', 'a5Wide', 'full', 'custom']

export const sheetSize = (id: KnownSheetId, printer: PrinterId): SheetSize => (id === 'full' ? PRINTERS[printer].fullSheet : PAPER_SIZES[id])

export function sheetFor({ width, height }: SheetSize, printer: PrinterId): SheetId {
  const isIt = (id: SheetId): boolean => {
    if (id === 'custom') return false
    const size = sheetSize(id, printer)
    return size.width === width && size.height === height
  }
  return SHEET_IDS.find(isIt) ?? 'custom'
}

/** The part of the bed the tip can reach, in bed millimetres. */
const reach = (profile: Profile): Bounds | null =>
  drawingArea(profile, { width: profile.bed.x, height: profile.bed.y, originX: 0, originY: 0 })

const middle = (from: number, to: number, size: number): number => Math.round((from + to - size) / 2)

/**
 * Lays a sheet in the middle of what the pen can reach, on whole millimetres so it can be
 * placed with a ruler. A sheet that is too deep starts at the front edge of the bed.
 */
export function laidOut({ width, height }: SheetSize, profile: Profile): Paper {
  const { bed } = profile
  const { minX, minY, maxX, maxY } = reach(profile) ?? { minX: 0, minY: 0, maxX: bed.x, maxY: bed.y }
  const originX = width <= maxX - minX ? middle(minX, maxX, width) : middle(0, bed.x, width)
  const originY = height <= maxY - minY ? middle(minY, maxY, height) : 0
  return { width, height, originX, originY }
}

/** Whether the clips at the left and right edges of the bed hold the sheet: it has to go under both. */
export const reachesClips = ({ width, originX }: Paper, bed: Profile['bed']): boolean => originX < CLIP_MARGIN && originX + width > bed.x - CLIP_MARGIN

export const hangsOverBed = ({ width, height, originX, originY }: Paper, bed: Profile['bed']): boolean =>
  originX < 0 || originY < 0 || originX + width > bed.x || originY + height > bed.y
