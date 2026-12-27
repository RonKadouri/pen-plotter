import type { Bounds, Point, Stroke } from '../core/types'
import { between, SAME_POINT } from './points'

export interface ClipResult {
  readonly strokes: readonly Stroke[]
  /** How many of the given strokes lost ink. */
  readonly clipped: number
}

/** Half the finest step the file can express, mm. A point outside by no more than this moves onto the edge. */
const EDGE_TOLERANCE = 0.005 + SAME_POINT

/** Cuts strokes at the edges of `area`. Whatever comes in, no point that comes out lies outside. */
export function clipStrokes(strokes: readonly Stroke[], area: Bounds): ClipResult {
  const kept: Stroke[] = []
  let clipped = 0
  for (const stroke of strokes) {
    if (isAllInside(stroke.points, area)) {
      kept.push(stroke)
      continue
    }
    const points = stroke.points.map((point) => moveOntoEdge(point, area))
    if (isAllInside(points, area)) {
      kept.push({ ...stroke, points })
      continue
    }
    clipped += 1
    for (const piece of cutPath(stroke.closed ? fromOutside(points, area) : points, area)) {
      kept.push({ points: piece, closed: false, pen: stroke.pen })
    }
  }
  return { strokes: kept, clipped }
}

const isInside = ({ x, y }: Point, area: Bounds): boolean =>
  x >= area.minX && x <= area.maxX && y >= area.minY && y <= area.maxY

const isAllInside = (points: readonly Point[], area: Bounds): boolean => points.every((point) => isInside(point, area))

const clamp = ({ x, y }: Point, area: Bounds): Point => ({
  x: Math.min(area.maxX, Math.max(area.minX, x)),
  y: Math.min(area.maxY, Math.max(area.minY, y)),
})

function moveOntoEdge(point: Point, area: Bounds): Point {
  const nearest = clamp(point, area)
  const isClose = Math.abs(nearest.x - point.x) <= EDGE_TOLERANCE && Math.abs(nearest.y - point.y) <= EDGE_TOLERANCE
  return isClose ? nearest : point
}

/** The whole way round a loop, starting from a point outside, so no piece inside is split at the start. */
function fromOutside(points: readonly Point[], area: Bounds): readonly Point[] {
  const start = points.findIndex((point) => !isInside(point, area))
  return [...points.slice(start), ...points.slice(0, start + 1)]
}

function cutPath(path: readonly Point[], area: Bounds): readonly (readonly Point[])[] {
  const pieces: Point[][] = []
  let isPenDown = false
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1], path[i]]
    const part = partInside(a, b, area)
    if (part === null) {
      isPenDown = false
      continue
    }
    if (!isPenDown) pieces.push([cutPoint(a, b, part.enter, area)])
    pieces[pieces.length - 1].push(cutPoint(a, b, part.leave, area))
    isPenDown = part.leave === 1
  }
  return pieces
}

/** Corners that are not cut stay as they are. The clamp only takes a last bit of rounding off a real cut. */
const cutPoint = (a: Point, b: Point, t: number, area: Bounds): Point => clamp(t === 1 ? b : between(a, b, t), area)

/**
 * Where the way from `a` to `b` enters and leaves the area, as fractions of its length (Liang-Barsky).
 * Null when it misses the area or only touches it: a touch is not a line, and must not become a dot.
 * Coordinates that are not numbers end up here as NaN and count as a miss.
 */
function partInside(a: Point, b: Point, area: Bounds): { readonly enter: number; readonly leave: number } | null {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const sides = [
    { speed: -dx, room: a.x - area.minX },
    { speed: dx, room: area.maxX - a.x },
    { speed: -dy, room: a.y - area.minY },
    { speed: dy, room: area.maxY - a.y },
  ]
  let enter = 0
  let leave = 1
  for (const { speed, room } of sides) {
    if (speed === 0 && room < 0) return null
    if (speed < 0) enter = Math.max(enter, room / speed)
    else if (speed !== 0) leave = Math.min(leave, room / speed)
  }
  return enter < leave ? { enter, leave } : null
}
