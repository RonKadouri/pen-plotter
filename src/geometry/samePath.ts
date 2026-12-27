import type { Point, Stroke } from '../core/types'
import { between, distanceToSegment, penPath } from './points'

/** How far along one piece of a line we have come, 0 to 1, and which piece of the other line runs beside it. */
interface Progress {
  readonly done: number
  readonly beside: number
}

/** Halvings to find where two lines part. Even across the whole bed that is exact to a thousandth of a millimetre. */
const HALVINGS = 20
/** Steps along a piece that are smaller than this share of it lead nowhere. */
const SMALLEST_STEP = 1e-6

/**
 * True when two lines leave the same ink: every part of each lies within `tolerance` of the other. Direction,
 * starting point and the number of points on the way make no difference. Comparing corners alone would not
 * do, because a square and an hourglass have the same four. Meant for lines; a dot has no course to compare.
 */
export function isSamePath(a: Stroke, b: Stroke, tolerance: number): boolean {
  const [pathA, pathB] = [penPath(a), penPath(b)]
  return staysBeside(pathA, pathB, tolerance) && staysBeside(pathB, pathA, tolerance)
}

function staysBeside(path: readonly Point[], other: readonly Point[], tolerance: number): boolean {
  let beside = 0
  for (let i = 1; i < path.length; i++) {
    let progress: Progress = { done: 0, beside }
    while (progress.done < 1) {
      const next = follow(path[i - 1], path[i], progress, other, tolerance)
      if (next === null) return false
      progress = next
    }
    beside = progress.beside
  }
  return true
}

/**
 * Looks for a piece of the other line that stays beside a-b further than we have come. The search spreads
 * out from the last piece used, so following a true repeat takes a few looks per piece, not all of them.
 */
function follow(a: Point, b: Point, from: Progress, other: readonly Point[], tolerance: number): Progress | null {
  const count = other.length - 1
  for (let look = 0; look < count; look++) {
    const offset = look % 2 === 0 ? -look / 2 : (look + 1) / 2
    const beside = (from.beside + offset + count) % count
    const done = partingPoint(a, b, from.done, other[beside], other[beside + 1], tolerance)
    if (done === 1 || done > from.done + SMALLEST_STEP) return { done, beside }
  }
  return null
}

/** How far a-b, from `start` on, stays within `tolerance` of the piece c-d. */
function partingPoint(a: Point, b: Point, start: number, c: Point, d: Point, tolerance: number): number {
  const isClose = (t: number): boolean => distanceToSegment(between(a, b, t), c, d) <= tolerance
  if (!isClose(start)) return start
  if (isClose(1)) return 1
  // The zone around a straight piece has no dents, so once a straight line leaves it, it stays out.
  let [close, away] = [start, 1]
  for (let i = 0; i < HALVINGS; i++) {
    const middle = (close + away) / 2
    if (isClose(middle)) close = middle
    else away = middle
  }
  return close
}
