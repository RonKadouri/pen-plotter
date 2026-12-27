import type { FileHeights } from './file-heights'
import { finding, NO_FINDINGS, orUnknown, rounded } from './findings'
import type { Finding } from './findings'
import { isKnown } from './motion'
import type { Position } from './motion'
import { distance, inkOf, touches } from './pen'
import type { Ink, Pen } from './pen'

/** The tip counts as standing still within this distance: a press or release is never exact. */
export const STILL = 0.05 + 1e-9

/** What the pen has done on the paper since it last came down on it. */
export interface Touch {
  /** The lowest height it has been at. Null in the air. */
  readonly lowest: number | null
  /** How far the tip has gone sideways since it was last at a drawing height, mm. */
  readonly slip: number
}

export const IN_THE_AIR: Touch = { lowest: null, slip: 0 }

/** From the first height that counts as down, so that nothing falls between hovering and drawing. */
export const inkOn = (from: Position, to: Position, pen: Pen): Ink | null =>
  isKnown(from) && isKnown(to) ? inkOf(pen, from, to, pen.touchZ) : null

export const inkLength = (ink: Ink | null): number => (ink === null ? 0 : distance(ink.start, ink.end))

const isDown = (z: number | null, pen: Pen): z is number => z !== null && touches(pen, z)

/** The drawing height that a height in the file stands for, if any. */
const drawHeightAt = (z: number | null, { drawHeights, heightTolerance }: FileHeights): number | undefined =>
  z === null ? undefined : drawHeights.find((height) => Math.abs(z - height) <= heightTolerance)

/** A level move at a drawing height, which is what drawing is. */
function isDrawing(from: Position, to: Position, heights: FileHeights): boolean {
  const height = drawHeightAt(from.z, heights)
  return height !== undefined && height === drawHeightAt(to.z, heights)
}

export function touchAfter(before: Touch, from: Position, to: Position, heights: FileHeights): Touch {
  if (!isDown(to.z, heights.pen)) return IN_THE_AIR
  const slip = isDrawing(from, to, heights) ? 0 : before.slip + inkLength(inkOn(from, to, heights.pen))
  return { lowest: Math.min(before.lowest ?? to.z, to.z), slip }
}

/**
 * Part of rule 8. On the way between touching and drawing the nozzle goes sideways to keep the leaning tip where it
 * is, so what counts is how far the tip itself goes. A dot is drawn where the pen went lowest.
 */
export function drawsAtHeight(from: Position, to: Position, before: Touch, heights: FileHeights): readonly Finding[] {
  const wrongAt = (z: number): readonly Finding[] => [finding('ink-height', { z: rounded(z), draw: heights.drawHeights.map(orUnknown).join(', ') })]
  const { pen } = heights
  const length = inkLength(inkOn(from, to, pen))
  if (length > 0 && !isDrawing(from, to, heights) && before.slip + length > STILL) return wrongAt(heightOfInk(from, to, heights))
  const isLift = isDown(from.z, pen) && to.z !== null && !isDown(to.z, pen)
  return isLift && before.lowest !== null && drawHeightAt(before.lowest, heights) === undefined ? wrongAt(before.lowest) : NO_FINDINGS
}

/** The end of the ink that is not at a drawing height, or the lower one when both are. */
function heightOfInk(from: Position, to: Position, heights: FileHeights): number {
  const ends = [from.z, to.z].map((z) => Math.min(z ?? NaN, heights.pen.landingZ))
  return ends.find((z) => drawHeightAt(z, heights) === undefined) ?? Math.min(...ends)
}
