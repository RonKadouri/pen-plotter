import type { Point, Stroke } from '../core/types'
import { requireAtLeast } from './checks'
import { distance, distanceToSegment, makeStroke } from './points'

/** How far, mm, a simplified line may lie from the original. */
const SIMPLIFY_TOLERANCE = 0.05

/**
 * Drops the points a line can do without (Ramer-Douglas-Peucker). No part of it moves by more than
 * `tolerance`, and an open line keeps its two ends. A stroke with nothing to drop comes back as it is.
 */
export function simplifyStrokes(strokes: readonly Stroke[], tolerance: number = SIMPLIFY_TOLERANCE): readonly Stroke[] {
  requireAtLeast('tolerance', tolerance, 0)
  return strokes.map((stroke) => simplifyStroke(stroke, tolerance))
}

function simplifyStroke(stroke: Stroke, tolerance: number): Stroke {
  const { points, closed, pen } = stroke
  if (points.length < 3) return stroke
  const kept = closed ? simplifyLoop(points, tolerance) : simplifyLine(points, tolerance)
  return kept.length === points.length ? stroke : makeStroke(kept, closed, pen)
}

function simplifyLine(points: readonly Point[], tolerance: number): readonly Point[] {
  const keep = markCorners(points, [0, points.length - 1], tolerance)
  return points.filter((_, i) => keep[i])
}

/**
 * A loop has no ends to hold on to. Two points at opposite extremes take their place: they are true
 * corners of the shape, while the point it happens to start at may lie halfway along a side.
 */
function simplifyLoop(points: readonly Point[], tolerance: number): readonly Point[] {
  const count = points.length
  const start = farthestFromFirst(points)
  const path = [...points.slice(start), ...points.slice(0, start + 1)]
  const keep = markCorners(path, [0, farthestFromFirst(path), count], tolerance)
  return points.filter((_, i) => keep[(i - start + count) % count])
}

/** The index of the point farthest from the first one, never the first itself. */
function farthestFromFirst(points: readonly Point[]): number {
  let farthest = 1
  let reach = 0
  for (let i = 1; i < points.length; i++) {
    const away = distance(points[0], points[i])
    if (away <= reach) continue
    farthest = i
    reach = away
  }
  return farthest
}

/**
 * Marks the points to keep: the anchors, and between two kept points the one that lies farthest from the
 * straight line joining them, as long as that is further than the tolerance. The list of stretches still to
 * check takes the place of recursion, which would run out of stack on a long line.
 */
function markCorners(points: readonly Point[], anchors: readonly number[], tolerance: number): Uint8Array {
  const keep = new Uint8Array(points.length)
  for (const anchor of anchors) keep[anchor] = 1
  const stretches = anchors.slice(1).map((anchor, i): readonly [number, number] => [anchors[i], anchor])
  for (let stretch = stretches.pop(); stretch; stretch = stretches.pop()) {
    const [first, last] = stretch
    const corner = sharpestCorner(points, first, last, tolerance)
    if (corner === null) continue
    keep[corner] = 1
    stretches.push([first, corner], [corner, last])
  }
  return keep
}

/** The point between two others that lies farthest from the straight piece joining them. Null when none is too far. */
function sharpestCorner(points: readonly Point[], first: number, last: number, tolerance: number): number | null {
  let corner: number | null = null
  let farthest = tolerance
  for (let i = first + 1; i < last; i++) {
    const away = distanceToSegment(points[i], points[first], points[last])
    if (away <= farthest) continue
    corner = i
    farthest = away
  }
  return corner
}
