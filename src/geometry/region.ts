import type { Bounds, FillRule, Point } from '../core/types'
import type { Edge } from './boundary'
import type { BoxFinder } from './boxFinder'
import { createBoxFinder, createEdgeFinder } from './boxFinder'
import { boundsOf } from './points'
import type { Crossing, Span } from './spans'
import { edgesOf, spansInside, withoutSpans, xAtHeight } from './spans'

/** A filled area that is asked about many times. */
export interface Region {
  readonly box: Bounds
  /** Roughly how much it fills, mm². A frame around the page is small, however far it reaches. */
  readonly size: number
  /**
   * The stretches inside the area along the row at height `y`, from left to right. All of them that reach into the part
   * of the row that is asked for, and perhaps others.
   */
  readonly spansAt: (y: number, from?: number, to?: number) => readonly Span[]
  readonly edgesIn: BoxFinder<Edge>
  readonly contains: (point: Point) => boolean
}

/** The largest first, because it hides the most and may leave nothing for the others to do. */
export const largestFirst = (regions: readonly Region[]): readonly Region[] => regions.toSorted((a, b) => b.size - a.size)

/** What is left of the stretches along the row at height `y` where none of the covers lies on top. */
export function uncovered(spans: readonly Span[], covers: readonly Region[], y: number): readonly Span[] {
  let left = spans
  for (const cover of covers) {
    if (left.length === 0) return left
    left = withoutSpans(left, cover.spansAt(y, left[0].from, left[left.length - 1].to))
  }
  return left
}

/** Twice the area inside an outline, by the way it turns. */
const turnedArea = (points: readonly Point[]): number =>
  points.reduce((sum, a, i) => {
    const b = points[(i + 1) % points.length]
    return sum + a.x * b.y - b.x * a.y
  }, 0)

/** One outline of an area. */
interface Part {
  readonly box: Bounds
  readonly edgesIn: BoxFinder<Edge>
}

function partOf(points: readonly Point[]): readonly Part[] {
  const box = boundsOf(points)
  return box ? [{ box, edgesIn: createEdgeFinder(edgesOf(points)) }] : []
}

/** Every outline counts as closed. Null when there is nothing to fill. */
export function createRegion(outlines: readonly (readonly Point[])[], fill: FillRule): Region | null {
  const areas = outlines.filter((points) => points.length > 2)
  const box = boundsOf(areas.flat())
  if (box === null) return null
  // The parts of an outline can come in any order. Upwards, those that one row meets are neighbours in the list.
  const parts = areas.flatMap(partOf).toSorted((one, other) => one.box.minY - other.box.minY)
  const partsIn = parts.length > 1 ? createBoxFinder(parts, (part) => part.box) : () => parts
  const edgesIn = (around: Bounds): readonly Edge[] => partsIn(around).flatMap((part) => part.edgesIn(around))

  /** Where the row at height `y` meets the outlines that reach into the stretch. Any other goes up as often as down there. */
  const crossingsAt = (y: number, from: number, to: number): readonly Crossing[] => {
    const crossings: Crossing[] = []
    for (const part of partsIn({ minX: from, minY: y, maxX: to, maxY: y })) {
      for (const edge of part.edgesIn({ minX: -Infinity, minY: y, maxX: Infinity, maxY: y })) {
        // A corner on the row belongs to the piece above it only, as in every scan.
        if (edge.a.y <= y !== edge.b.y <= y) crossings.push({ x: xAtHeight(edge, y), direction: edge.b.y > edge.a.y ? 1 : -1 })
      }
    }
    return crossings
  }

  const contains = ({ x, y }: Point): boolean => {
    if (!(x >= box.minX && x <= box.maxX && y >= box.minY && y <= box.maxY)) return false
    const turns = edgesIn({ minX: x, minY: y, maxX: Infinity, maxY: y })
      .filter((edge) => edge.a.y <= y !== edge.b.y <= y && xAtHeight(edge, y) > x)
      .map(({ a, b }) => (b.y > a.y ? 1 : -1))
    return fill === 'evenodd' ? turns.length % 2 === 1 : turns.reduce((sum, turn) => sum + turn, 0) !== 0
  }

  return {
    box,
    size: Math.abs(areas.reduce((sum, points) => sum + turnedArea(points), 0)) / 2,
    spansAt: (y, from = -Infinity, to = Infinity) => spansInside(crossingsAt(y, from, to), fill),
    edgesIn,
    contains,
  }
}
