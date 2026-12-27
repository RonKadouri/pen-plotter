import type { Bounds, Point, Shape } from '../core/types'
import { flattenCubic, turningPoints, type Cubic } from './curves'
import { boundsOf, isFinitePoint } from './points'

/** The box around the ink of a drawing, in its own millimetres with y pointing down. */
export interface InkBox extends Bounds {
  /** The ink's outermost corners: all that its size depends on at any angle. Left out when the ink fills the box, as a picture does. */
  readonly hull?: readonly Point[]
}

/** How far the hull may cut into a curve, as a share of the drawing. At 400 mm that is 0.02 mm. */
const FINENESS = 5e-5
/** For a drawing so small that a share of it is only rounding, mm. */
const FINEST = 1e-6

/** Positive when the way over `b` to `c` turns towards the y axis, coming from the x axis. */
const turn = (a: Point, b: Point, c: Point): number => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)

/** One side of the hull, from the first point to the last. The last is left out, since the other side begins with it. */
function chain(sorted: readonly Point[]): readonly Point[] {
  const kept: Point[] = []
  for (const point of sorted) {
    while (kept.length > 1 && turn(kept[kept.length - 2], kept[kept.length - 1], point) <= 0) kept.pop()
    kept.push(point)
  }
  return kept.slice(0, -1)
}

const isInside = (hull: readonly Point[], point: Point): boolean =>
  hull.length > 2 && hull.every((corner, i) => turn(corner, hull[(i + 1) % hull.length], point) >= 0)

/** Andrew's monotone chain. */
function hullOf(points: readonly Point[]): readonly Point[] {
  const sorted = points.toSorted((a, b) => a.x - b.x || a.y - b.y)
  const [first, last] = [sorted[0], sorted[sorted.length - 1]]
  if (first === undefined || (first.x === last.x && first.y === last.y)) return sorted.slice(0, 1)
  return [...chain(sorted), ...chain(sorted.toReversed())]
}

/** Evenly around the compass. More of them leave fewer points over, and take longer to look in. */
const DIRECTIONS: readonly Point[] = Array.from({ length: 16 }, (_, i) => ({ x: Math.cos((i * Math.PI) / 8), y: Math.sin((i * Math.PI) / 8) }))

const furthest = (points: readonly Point[], { x, y }: Point): Point =>
  points.reduce((best, point) => (point.x * x + point.y * y > best.x * x + best.y * y ? point : best))

/** A few corners of the hull. Nearly everything lies inside them, and looking there is quick. */
const coreOf = (points: readonly Point[]): readonly Point[] =>
  points.length === 0 ? [] : hullOf(DIRECTIONS.map((direction) => furthest(points, direction)))

/**
 * The corners of the tightest shape without hollows around the points. A drawing can have millions of them,
 * nearly all well inside, so those are left out before the slow part, which is putting the rest in order.
 */
export function convexHull(points: readonly Point[]): readonly Point[] {
  const finite = points.filter(isFinitePoint)
  const core = coreOf(finite)
  return hullOf([...core, ...finite.filter((point) => !isInside(core, point))])
}

/** The curves with a handle outside these corners. Any other stays between its four points, so it cannot add to it. */
const bulging = (shapes: readonly Shape[], corners: readonly Point[]): readonly Cubic[] =>
  shapes.flatMap(({ subPaths }) =>
    subPaths.flatMap(({ start, segments }) =>
      segments.flatMap((segment, i) => {
        if (segment.kind !== 'cubic' || (isInside(corners, segment.c1) && isInside(corners, segment.c2))) return []
        return [{ ...segment, from: i === 0 ? start : segments[i - 1].to }]
      }),
    ),
  )

/** The box and the hull of everything the pen follows. Null when there is nothing to draw. */
export function inkBox(shapes: readonly Shape[]): InkBox | null {
  const ends = convexHull(shapes.flatMap(({ subPaths }) => subPaths.flatMap(({ start, segments }) => [start, ...segments.map(({ to }) => to)])))
  const curves = bulging(shapes, coreOf(ends))
  const rough = convexHull([...ends, ...curves.flatMap(turningPoints)])
  const box = boundsOf(rough)
  if (box === null) return null
  const tolerance = Math.max(FINEST, FINENESS * Math.max(box.maxX - box.minX, box.maxY - box.minY))
  return { ...box, hull: convexHull([...rough, ...curves.flatMap((curve) => flattenCubic(curve, tolerance))]) }
}
