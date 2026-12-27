import type { Bounds, Stroke } from '../core/types'
import { createNearIndex } from './nearby'
import { boundsOf, isSamePoint, SAME_POINT, strokeLength } from './points'
import { isSamePath } from './samePath'

export interface UniqueStrokes {
  readonly strokes: readonly Stroke[]
  /** Lines and dots that were already drawn by an earlier one. */
  readonly duplicates: number
}

export interface VisibleStrokes {
  readonly strokes: readonly Stroke[]
  /** Lines too short to see. */
  readonly dropped: number
}

/** Lines shorter than this in total, mm, are specks left over from the drawing program. */
export const SHORTEST_LINE = 0.2
/** Two lines this close along their whole way, mm, are one line drawn twice. */
const REPEAT_DISTANCE = 0.05
/** Neighbouring pieces of a finely cut line are close only because they are short. A repeat is closer than this share of its length. */
const REPEAT_SHARE = 1 / 4

/**
 * Removes what an earlier line or dot already draws. Short lines stay: a circle can be written as hundreds of them,
 * and only once they are joined does it show which are specks.
 */
export function removeRepeats(strokes: readonly Stroke[]): UniqueStrokes {
  const drawn = strokes.filter((stroke) => isDot(stroke) || strokeLength(stroke) > SAME_POINT)
  const unique = withoutRepeats(drawn)
  return { strokes: unique, duplicates: drawn.length - unique.length }
}

/** Removes specks, once lines are joined. An intentional dot stays. */
export function dropSpecks(strokes: readonly Stroke[]): VisibleStrokes {
  const visible = strokes.filter((stroke) => isDot(stroke) || isLongEnough(stroke))
  return { strokes: visible, dropped: strokes.length - visible.length }
}

const isDot = ({ points }: Stroke): boolean => points.length === 1

/** From 10 to 10.2 is a rounding error short of 0.2, and still counts as 0.2. */
export const isLongEnough = (stroke: Stroke): boolean => strokeLength(stroke) >= SHORTEST_LINE - SAME_POINT

function withoutRepeats(strokes: readonly Stroke[]): readonly Stroke[] {
  // Lines that run within some distance of each other have boxes whose sides differ by no more than that,
  // so the box finds every possible repeat, whatever the direction, start or number of points.
  const index = createNearIndex(REPEAT_DISTANCE)
  const kept: Stroke[] = []
  for (const stroke of strokes) {
    const box = sidesOf(boundsOf(stroke.points))
    const reach = Math.min(REPEAT_DISTANCE, REPEAT_SHARE * strokeLength(stroke))
    const same = index.near(box).find((id) => isRepeat(stroke, kept[id], reach))
    if (same === undefined) {
      index.add(box, kept.length)
      kept.push(stroke)
    } else if (isLongEnough(stroke) && !isLongEnough(kept[same])) {
      // The shorter one alone could be dropped as a speck later, and take the longer one with it.
      index.add(box, same)
      kept[same] = stroke
    }
  }
  return kept
}

const sidesOf = (box: Bounds | null): readonly number[] => (box ? [box.minX, box.minY, box.maxX, box.maxY] : [])

function isRepeat(a: Stroke, b: Stroke, reach: number): boolean {
  if (a.pen !== b.pen || isDot(a) !== isDot(b)) return false
  return isDot(a) ? isSamePoint(a.points[0], b.points[0]) : isSamePath(a, b, reach)
}
