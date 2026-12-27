import type { Point, Segment, SubPath } from '../../core/types'
import type { Arc } from './arc'
import { arcSegments } from './arc'
import type { Matrix } from './matrix'
import { applyMatrix } from './matrix'

/** Builds subpaths from pen instructions, the way path data gives them. */
export interface Outline {
  readonly moveTo: (to: Point) => void
  readonly lineTo: (to: Point) => void
  readonly cubicTo: (c1: Point, c2: Point, to: Point) => void
  readonly quadraticTo: (control: Point, to: Point) => void
  readonly arcTo: (arc: Arc, to: Point) => void
  readonly close: () => void
  /** Where the next instruction starts from. */
  readonly position: () => Point
  readonly finish: () => readonly SubPath[]
}

const ORIGIN: Point = { x: 0, y: 0 }

const isSame = (one: Point, other: Point): boolean => one.x === other.x && one.y === other.y

const pointsOf = (segment: Segment): readonly Point[] =>
  segment.kind === 'line' ? [segment.to] : [segment.c1, segment.c2, segment.to]

const hasNoLength = (from: Point, segment: Segment): boolean =>
  pointsOf(segment).every((point) => isSame(point, from))

/** The point two thirds of the way to the control point of a quadratic curve, which makes the cubic the same curve. */
const raise = (end: Point, control: Point): Point => ({
  x: (end.x + 2 * control.x) / 3,
  y: (end.y + 2 * control.y) / 3,
})

export function createOutline(): Outline {
  const finished: SubPath[] = []
  let start = ORIGIN
  let position = ORIGIN
  let segments: Segment[] = []
  /** What came last. A pen that has `drawn` may have gone nowhere, which leaves a dot. */
  let state: 'closed' | 'moved' | 'drawn' = 'closed'

  const endSubPath = (isClosed: boolean): void => {
    // A line that goes nowhere is how a dot is written, closed or not.
    if (segments.length > 0) finished.push({ start, segments, closed: isClosed })
    else if (state === 'drawn') finished.push({ start, segments: [], closed: false })
    segments = []
    state = 'closed'
  }
  const add = (segment: Segment): void => {
    if (!hasNoLength(position, segment)) segments.push(segment)
    position = segment.to
    state = 'drawn'
  }
  const cubicTo = (c1: Point, c2: Point, to: Point): void => add({ kind: 'cubic', c1, c2, to })

  return {
    moveTo: (to) => {
      endSubPath(false)
      start = to
      position = to
      state = 'moved'
    },
    lineTo: (to) => add({ kind: 'line', to }),
    cubicTo,
    quadraticTo: (control, to) => cubicTo(raise(position, control), raise(to, control), to),
    arcTo: (arc, to) => {
      state = 'drawn'
      arcSegments(position, arc, to).forEach(add)
    },
    close: () => {
      if (state === 'moved') state = 'drawn'
      endSubPath(true)
      position = start
    },
    position: () => position,
    finish: () => {
      endSubPath(false)
      return finished
    },
  }
}

/** Moves every point of a subpath. Straight lines and cubics stay what they are under any matrix. */
export function mapSubPath({ start, segments, closed }: SubPath, matrix: Matrix): SubPath {
  const map = (point: Point): Point => applyMatrix(matrix, point)
  return {
    start: map(start),
    segments: segments.map((segment) =>
      segment.kind === 'line'
        ? { kind: 'line', to: map(segment.to) }
        : { kind: 'cubic', c1: map(segment.c1), c2: map(segment.c2), to: map(segment.to) },
    ),
    closed,
  }
}

/** The corners and the control points. The path stays inside the hull around them. */
export const allPoints = ({ start, segments }: SubPath): readonly Point[] => [start, ...segments.flatMap(pointsOf)]

/** The longer side of the box around the points, control points included. */
export function extentOf(subPath: SubPath): number {
  const points = allPoints(subPath)
  const spread = (values: readonly number[]): number =>
    values.reduce((most, value) => Math.max(most, value), -Infinity) -
    values.reduce((least, value) => Math.min(least, value), Infinity)
  return Math.max(spread(points.map(({ x }) => x)), spread(points.map(({ y }) => y)))
}

export const isFinitePath = (subPath: SubPath): boolean =>
  allPoints(subPath).every(({ x, y }) => Number.isFinite(x) && Number.isFinite(y))

/** How far from a straight line, as a share of its length, points may be through rounding alone. */
const STRAIGHTNESS = 1e-9

/** False when all points are on one line, so that there is nothing to fill. */
export function enclosesArea(subPath: SubPath): boolean {
  const { start } = subPath
  const offsets = allPoints(subPath).map(({ x, y }) => ({ x: x - start.x, y: y - start.y }))
  const lengthOf = ({ x, y }: Point): number => Math.hypot(x, y)
  const farthest = offsets.reduce((best, offset) => (lengthOf(offset) > lengthOf(best) ? offset : best), ORIGIN)
  const reach = lengthOf(farthest)
  return offsets.some(({ x, y }) => Math.abs(x * farthest.y - y * farthest.x) > STRAIGHTNESS * reach * reach)
}
