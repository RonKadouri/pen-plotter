import type { Point, Stroke } from '../core/types'
import { checkStart, checkStrokes } from './checkInput'
import { distance } from './distance'
import { arrival, departure } from './visit'

/** The front-left corner of the sheet. */
export const PAPER_CORNER: Point = { x: 0, y: 0 }

/** How far the pen moves in the air, in mm: from `start` to the first stroke, then from each stroke to the next. */
export function travelDistance(strokes: readonly Stroke[], start: Point = PAPER_CORNER): number {
  checkStart(start)
  checkStrokes(strokes)
  let total = 0
  let pen = start
  for (const stroke of strokes) {
    const visit = { stroke, from: 0 }
    total += distance(pen, arrival(visit))
    pen = departure(visit)
  }
  return total
}
