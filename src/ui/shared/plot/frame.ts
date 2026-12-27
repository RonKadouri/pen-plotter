import type { Paper, Placement, Point, Profile } from '../../../core/types'

/** What the preview shows, in bed millimetres. */
export interface Frame {
  readonly minX: number
  readonly minY: number
  readonly width: number
  readonly height: number
}

/** Room around the bed for its scale and for the sheet's edge, mm. */
const ROOM = 6

/** The whole bed, and all of the sheet even where it hangs over. */
export function frameAround(bed: Profile['bed'], { originX, originY, width, height }: Paper): Frame {
  const minX = Math.min(0, originX) - ROOM
  const minY = Math.min(0, originY) - ROOM
  return {
    minX,
    minY,
    width: Math.max(bed.x, originX + width) + ROOM - minX,
    height: Math.max(bed.y, originY + height) + ROOM - minY,
  }
}

/** Bed millimetres to pixels from the preview's top left. The front of the bed is at the bottom. */
export const toScreen = ({ minX, minY, height }: Frame, pxPerMm: number, { x, y }: Point): Point => ({
  x: (x - minX) * pxPerMm,
  y: (minY + height - y) * pxPerMm,
})

/** Where a drawing lies: its place on the sheet, and the sheet's on the bed. */
export interface Place {
  readonly paper: Paper
  readonly placement: Placement
}

const isSamePlace = (a: Place, b: Place): boolean =>
  a.paper.originX === b.paper.originX &&
  a.paper.originY === b.paper.originY &&
  a.placement.centerX === b.placement.centerX &&
  a.placement.centerY === b.placement.centerY &&
  a.placement.scale === b.placement.scale &&
  a.placement.rotationDeg === b.placement.rotationDeg

/**
 * The CSS transform that carries lines drawn for `from` over to `to`, so the picture follows
 * the hand while the real file is still being written. Null when there is nothing to move.
 */
export function offsetMatrix(frame: Frame, pxPerMm: number, from: Place, to: Place): string | null {
  if (isSamePlace(from, to)) return null
  const middle = ({ paper, placement }: Place): Point =>
    toScreen(frame, pxPerMm, { x: paper.originX + placement.centerX, y: paper.originY + placement.centerY })
  const [was, is] = [middle(from), middle(to)]
  const scale = to.placement.scale / from.placement.scale
  // Clockwise is positive both for a placement and for a screen whose y points down.
  const turn = ((to.placement.rotationDeg - from.placement.rotationDeg) * Math.PI) / 180
  const [cos, sin] = [scale * Math.cos(turn), scale * Math.sin(turn)]
  return `matrix(${[cos, sin, -sin, cos, is.x - (cos * was.x - sin * was.y), is.y - (sin * was.x + cos * was.y)].join(',')})`
}
