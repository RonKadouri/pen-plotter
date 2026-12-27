import type { Bounds, FillRule, Placement, Point, Shape, Stroke, SubPath } from '../core/types'
import { requireAtLeast } from './checks'
import { flattenCubic, turningPoints } from './curves'
import { createPlacement } from './placement'
import { boundsOf, isFinitePoint, makeStroke } from './points'

/** How far, in mm on the paper, straight lines may stray from the curve they replace. */
export const CURVE_TOLERANCE = 0.05
/** A tenth of the finest step the file can express. Asking for less only makes more points. */
const FINEST_TOLERANCE = 0.001

/** A shape on the paper, with its curves turned into straight lines. */
export interface PlacedShape {
  readonly strokes: readonly Stroke[]
  /** Null when the shape has no fill, so hatching skips it. */
  readonly fill: FillRule | null
  /** The edge of the filled area, where the strokes do not go around it. */
  readonly area?: readonly Stroke[]
  /** The rule for the area where it hides what was drawn before, or null when that shows through. Missing when it is `fill`. */
  readonly cover?: FillRule | null
}

/** The exact box around the ink, in the drawing's own millimetres. Null when there is nothing to draw. */
export function shapesBounds(shapes: readonly Shape[]): Bounds | null {
  return boundsOf(outermostPoints(shapes))
}

function* outermostPoints(shapes: readonly Shape[]): Generator<Point> {
  for (const { subPaths } of shapes) {
    for (const { start, segments } of subPaths) {
      yield start
      let from = start
      for (const segment of segments) {
        if (segment.kind === 'cubic') yield* turningPoints({ ...segment, from })
        yield segment.to
        from = segment.to
      }
    }
  }
}

/**
 * Moves shapes onto the paper and flattens their curves there. Flattening first and enlarging after
 * would enlarge the error too.
 */
export function placeShapes(
  shapes: readonly Shape[],
  box: Bounds,
  placement: Placement,
  tolerance: number = CURVE_TOLERANCE,
): readonly PlacedShape[] {
  requireAtLeast('tolerance', tolerance, FINEST_TOLERANCE)
  const { toPaper } = createPlacement(box, placement)
  const placeAll = (subPaths: readonly SubPath[]): readonly Stroke[] =>
    subPaths.map((subPath) => placeSubPath(subPath, toPaper, tolerance)).filter(({ points }) => points.length > 0)
  return shapes.map(({ subPaths, fill, area, cover }) => ({
    strokes: placeAll(subPaths),
    fill,
    ...(area && { area: placeAll(area) }),
    ...(cover !== undefined && { cover }),
  }))
}

function placeSubPath(subPath: SubPath, toPaper: (point: Point) => Point, tolerance: number): Stroke {
  const { start, segments, closed } = subPath
  let from = toPaper(start)
  const path: Point[] = [from]
  for (const segment of segments) {
    const to = toPaper(segment.to)
    if (segment.kind === 'cubic') {
      path.push(...flattenCubic({ from, c1: toPaper(segment.c1), c2: toPaper(segment.c2), to }, tolerance))
    } else {
      path.push(to)
    }
    from = to
  }
  // Checked last, so a coordinate that broke anywhere on the way is caught too.
  return makeStroke(path.filter(isFinitePoint), closed, 0)
}
