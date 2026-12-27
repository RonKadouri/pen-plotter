import type { Point } from '../../core/types'

/** A point on the edge of the ink. */
export interface EdgePoint extends Point {
  /** How far, in pixels, the edge may really lie from here. 0 when that is known exactly. */
  readonly slack: number
}

/** How far the blur spreads along the line, in points. Enough for stairs about ten pixels long. */
const SPREAD = 2
const REACH = 9
/** Holding the points within their slack brings some of the stairs back, so it takes more than one go. */
const ROUNDS = 3
/** The outline of a mark two pixels across. Anything smaller would be smoothed away. */
const MIN_POINTS = 8

const bell = (offset: number, spread: number): number => Math.exp(-((offset / spread) ** 2) / 2) / spread

/** By distance: twice a blur less the blur of that blur. Unlike a plain blur, this does not shrink curves. */
const WEIGHTS = Array.from(
  { length: REACH + 1 },
  (_, offset) => 2 * bell(offset, SPREAD) - bell(offset, SPREAD * Math.SQRT2),
)

/**
 * Smooths a closed line, moving every point within its slack. A picture without greys has nothing but stairs
 * for slanted edges, and shows only to within half a pixel where the edges really are.
 */
export function smoothStairs(contour: readonly EdgePoint[]): readonly Point[] {
  if (contour.length < MIN_POINTS || contour.every(({ slack }) => slack === 0)) return contour
  let line: readonly Point[] = contour
  for (let round = 0; round < ROUNDS; round++) {
    const current = line
    line = contour.map((home, i) => (home.slack === 0 ? home : holdBack(blurAt(i, current, contour), home)))
  }
  return line
}

/**
 * The weighted average of a point and as many neighbours on one side as on the other, up to the first point
 * that is known exactly. That way a straight edge stays straight all the way to the corner where it ends.
 */
function blurAt(index: number, line: readonly Point[], contour: readonly EdgePoint[]): Point {
  const count = line.length
  let total = WEIGHTS[0]
  let x = total * line[index].x
  let y = total * line[index].y
  for (let offset = 1; offset <= REACH; offset++) {
    const before = (index - offset + 2 * count) % count
    const after = (index + offset) % count
    const weight = WEIGHTS[offset]
    x += weight * (line[before].x + line[after].x)
    y += weight * (line[before].y + line[after].y)
    total += 2 * weight
    if (contour[before].slack === 0 || contour[after].slack === 0) break
  }
  return { x: x / total, y: y / total }
}

function holdBack(point: Point, home: EdgePoint): Point {
  const x = point.x - home.x
  const y = point.y - home.y
  const allowed = Math.min(1, home.slack / Math.hypot(x, y))
  return { x: home.x + x * allowed, y: home.y + y * allowed }
}
