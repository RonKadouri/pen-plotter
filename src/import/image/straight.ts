import type { Point } from '../../core/types'

/** An endless straight line. */
export interface Line {
  readonly through: Point
  /** Has length 1. */
  readonly direction: Point
}

/** Fits a line to the points numbered `first` to `last`. Null when too few of them count. */
export type StretchFitter = (first: number, last: number) => Line | null

/** Sums over some points: how many there are, and their x, y, x * x, x * y and y * y. */
type Sums = readonly [count: number, x: number, y: number, xx: number, xy: number, yy: number]

/** Keeps the meeting point of nearly parallel lines from running off. Barely felt when lines really cross. */
const PULL = 0.01

export const distanceBetween = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y)

/** The line closest to all points, pointing from the first towards the last. */
export function fitLine(points: readonly Point[]): Line {
  let [x, y, xx, xy, yy] = [0, 0, 0, 0, 0]
  for (const point of points) {
    x += point.x
    y += point.y
    xx += point.x * point.x
    xy += point.x * point.y
    yy += point.y * point.y
  }
  return lineFrom([points.length, x, y, xx, xy, yy], points[0], points[points.length - 1])
}

/**
 * Prepares line fits to many stretches of the same points, each as quick as the next however long it is.
 * Only points that count are used, and a stretch needs at least `minCount` of those. On a closed line the
 * numbers run on across the seam; on an open one a stretch is cut off at the ends.
 */
export function stretchFitter(
  points: readonly Point[],
  counts: (index: number) => boolean,
  minCount: number,
  isClosed: boolean,
): StretchFitter {
  const total = points.length
  const wrapped = (i: number): number => ((i % total) + total) % total
  const runningSum = (valueOf: (point: Point) => number): ((end: number) => number) => {
    const sums = new Float64Array(total + 1)
    for (let i = 0; i < total; i++) sums[i + 1] = sums[i] + (counts(i) ? valueOf(points[i]) : 0)
    return (end) => (isClosed ? Math.floor(end / total) * sums[total] + sums[wrapped(end)] : sums[end])
  }
  const count = runningSum(() => 1)
  const x = runningSum((point) => point.x)
  const y = runningSum((point) => point.y)
  const xx = runningSum((point) => point.x * point.x)
  const xy = runningSum((point) => point.x * point.y)
  const yy = runningSum((point) => point.y * point.y)

  return (first, last) => {
    const from = isClosed ? first : Math.max(0, first)
    const end = 1 + (isClosed ? last : Math.min(total - 1, last))
    if (total === 0 || end <= from) return null
    const between = (sum: (end: number) => number): number => sum(end) - sum(from)
    const used = between(count)
    if (used < minCount) return null
    const sums: Sums = [used, between(x), between(y), between(xx), between(xy), between(yy)]
    return lineFrom(sums, points[wrapped(from)], points[wrapped(end - 1)])
  }
}

function lineFrom([count, x, y, xx, xy, yy]: Sums, first: Point, last: Point): Line {
  const through = { x: x / count, y: y / count }
  const angle = Math.atan2(2 * (xy - x * through.y), xx - x * through.x - yy + y * through.y) / 2
  const direction = { x: Math.cos(angle), y: Math.sin(angle) }
  const isForwards = (last.x - first.x) * direction.x + (last.y - first.y) * direction.y >= 0
  return { through, direction: isForwards ? direction : { x: -direction.x, y: -direction.y } }
}

export function middleOf(points: readonly Point[]): Point {
  let x = 0
  let y = 0
  for (const point of points) {
    x += point.x
    y += point.y
  }
  return { x: x / points.length, y: y / points.length }
}

export function distanceToLine(point: Point, { through, direction }: Line): number {
  return Math.abs((point.x - through.x) * direction.y - (point.y - through.y) * direction.x)
}

/** The point closest to all lines together (least squares), or `near` when the lines do not settle it. */
export function meetingPoint(lines: readonly Line[], near: Point): Point {
  let xx = PULL
  let xy = 0
  let yy = PULL
  let pullX = 0
  let pullY = 0
  for (const { through, direction } of lines) {
    // Only the distance at right angles to the line counts.
    const x = -direction.y
    const y = direction.x
    const offset = (through.x - near.x) * x + (through.y - near.y) * y
    xx += x * x
    xy += x * y
    yy += y * y
    pullX += x * offset
    pullY += y * offset
  }
  const determinant = xx * yy - xy * xy
  return {
    x: near.x + (yy * pullX - xy * pullY) / determinant,
    y: near.y + (xx * pullY - xy * pullX) / determinant,
  }
}
