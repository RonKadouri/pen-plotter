import type { Bounds, Point } from '../core/types'
import { createEdgeFinder } from './boxFinder'
import { distanceToSegment } from './points'

/** One straight piece of an outline. */
export interface Edge {
  readonly a: Point
  readonly b: Point
}

export interface Boundary {
  /** Tells whether the straight way from `p` to `q` crosses or touches an edge. A wrong yes only costs a pen lift. */
  readonly isCrossed: (p: Point, q: Point) => boolean
  /** Tells whether an edge comes within `reach`, mm, of `p`. */
  readonly isNear: (p: Point, reach: number) => boolean
}

/** Answers questions about a set of edges without looking at all of them each time. */
export function createBoundary(edges: readonly Edge[]): Boundary {
  const edgesIn = createEdgeFinder(edges)
  return {
    isCrossed: (p, q) => edgesIn(boxAround(p, q, 0)).some(({ a, b }) => isTouching(p, q, a, b)),
    isNear: (p, reach) => edgesIn(boxAround(p, p, reach)).some(({ a, b }) => distanceToSegment(p, a, b) <= reach),
  }
}

const boxAround = (p: Point, q: Point, reach: number): Bounds => ({
  minX: Math.min(p.x, q.x) - reach,
  minY: Math.min(p.y, q.y) - reach,
  maxX: Math.max(p.x, q.x) + reach,
  maxY: Math.max(p.y, q.y) + reach,
})

/** Two pieces meet when the ends of each lie on different sides of the other. */
const isTouching = (p: Point, q: Point, a: Point, b: Point): boolean =>
  sideOf(p, q, a) * sideOf(p, q, b) <= 0 && sideOf(a, b, p) * sideOf(a, b, q) <= 0

/** Positive when `p` lies to the left of the way from `a` to `b`, negative to the right, zero on it. */
const sideOf = (a: Point, b: Point, p: Point): number => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)
