import type { Point } from '../core/types'
import { distance } from './points'

export interface Cubic {
  readonly from: Point
  readonly c1: Point
  readonly c2: Point
  readonly to: Point
}

/** Keeps a broken file from filling the memory. At 0.05 mm only a curve that is a kilometre long needs this many. */
const MAX_PIECES = 4096

export function pointOnCubic({ from, c1, c2, to }: Cubic, t: number): Point {
  const u = 1 - t
  const a = u * u * u
  const b = 3 * u * u * t
  const c = 3 * u * t * t
  const d = t * t * t
  return {
    x: a * from.x + b * c1.x + c * c2.x + d * to.x,
    y: a * from.y + b * c1.y + c * c2.y + d * to.y,
  }
}

/**
 * Points along the curve such that straight lines between them stay within `tolerance` of it. The
 * start is left out, since the piece before already ended there.
 *
 * Over a step h a chord strays at most h² / 8 times the second derivative, which is at most six times
 * the larger second difference of the control points. With h = 1 / n that gives the formula below.
 */
export function flattenCubic(curve: Cubic, tolerance: number): readonly Point[] {
  const { from, c1, c2, to } = curve
  const bend = Math.max(secondDifference(from, c1, c2), secondDifference(c1, c2, to))
  const pieces = Math.min(MAX_PIECES, Math.ceil(Math.sqrt((0.75 * bend) / tolerance)))
  const points: Point[] = []
  for (let i = 1; i < pieces; i++) points.push(pointOnCubic(curve, i / pieces))
  points.push(to)
  return points
}

const secondDifference = (a: Point, b: Point, c: Point): number =>
  distance({ x: a.x + c.x, y: a.y + c.y }, { x: 2 * b.x, y: 2 * b.y })

/** Where the curve turns round in x or in y. Together with its two ends these give its exact box. */
export function turningPoints(curve: Cubic): readonly Point[] {
  const { from, c1, c2, to } = curve
  const times = [...turningTimes(from.x, c1.x, c2.x, to.x), ...turningTimes(from.y, c1.y, c2.y, to.y)]
  return times.map((t) => pointOnCubic(curve, t))
}

/**
 * Solves a·t² + b·t + c = 0 for the derivative in one direction. Written as q / a and c / q the roots
 * stay accurate when `a` is tiny, and a root that does not exist comes out as NaN or infinite.
 */
function turningTimes(p0: number, p1: number, p2: number, p3: number): readonly number[] {
  const a = p3 - 3 * p2 + 3 * p1 - p0
  const b = 2 * (p0 - 2 * p1 + p2)
  const c = p1 - p0
  const root = Math.sqrt(b * b - 4 * a * c)
  const q = -(b + (b < 0 ? -root : root)) / 2
  return [q / a, c / q].filter((t) => t > 0 && t < 1)
}
