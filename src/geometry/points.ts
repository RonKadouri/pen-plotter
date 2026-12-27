import type { Bounds, Point, Stroke } from '../core/types'

/** Points closer together than this, in mm, are one point. The rest is rounding in the arithmetic. */
export const SAME_POINT = 1e-6

export function distance(a: Point, b: Point): number {
  const dx = a.x - b.x
  const dy = a.y - b.y
  return Math.sqrt(dx * dx + dy * dy)
}

/** The point a fraction `t` of the way from `a` to `b`. */
export const between = (a: Point, b: Point, t: number): Point => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
})

/** Distance to the nearest point of the piece from `a` to `b`, not of the endless line through them. */
export function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const squared = dx * dx + dy * dy
  const along = squared > 0 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / squared : 0
  return distance(p, between(a, b, Math.min(1, Math.max(0, along))))
}

/** Every point the pen passes: a closed stroke comes back to its first one. */
export const penPath = ({ points, closed }: Stroke): readonly Point[] =>
  closed && points.length > 0 ? [...points, points[0]] : points

export function strokeLength(stroke: Stroke): number {
  const path = penPath(stroke)
  let length = 0
  for (let i = 1; i < path.length; i++) length += distance(path[i - 1], path[i])
  return length
}

/** The box around the points, leaving out any that are not numbers. Null when none are left. */
export function boundsOf(points: Iterable<Point>): Bounds | null {
  let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const point of points) {
    if (!isFinitePoint(point)) continue
    minX = Math.min(minX, point.x)
    minY = Math.min(minY, point.y)
    maxX = Math.max(maxX, point.x)
    maxY = Math.max(maxY, point.y)
  }
  return minX <= maxX ? { minX, minY, maxX, maxY } : null
}

export const isFinitePoint = ({ x, y }: Point): boolean => Number.isFinite(x) && Number.isFinite(y)

/**
 * A stroke along `path` without repeated points, neither in a row nor at the end of a loop.
 * Two points enclose nothing: a loop of two is a line drawn there and back, so it is drawn once.
 */
export function makeStroke(path: readonly Point[], closed: boolean, pen: number): Stroke {
  const points: Point[] = []
  for (const point of path) {
    if (points.length === 0 || !isSamePoint(point, points[points.length - 1])) points.push(point)
  }
  while (closed && points.length > 1 && isSamePoint(points[0], points[points.length - 1])) points.pop()
  return { points, closed: closed && points.length > 2, pen }
}

export const isSamePoint = (a: Point, b: Point): boolean => distance(a, b) <= SAME_POINT
