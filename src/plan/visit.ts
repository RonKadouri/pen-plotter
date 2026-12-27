import type { Point, Stroke } from '../core/types'

/** A stroke, and the point where the pen comes down to draw it. */
export interface Visit {
  readonly stroke: Stroke
  /** Index into the stroke's points: either end of an open stroke, any point of a closed one. */
  readonly from: number
}

const otherEnd = ({ stroke, from }: Visit): number => stroke.points.length - 1 - from

/** Where the pen comes down. */
export const arrival = ({ stroke, from }: Visit): Point => stroke.points[from]

/** Where the pen comes up again. A closed stroke ends where it starts. */
export const departure = (visit: Visit): Point =>
  visit.stroke.points[visit.stroke.closed ? visit.from : otherEnd(visit)]

/** The same stroke drawn the other way. That moves neither end of a closed one, so it stays as it is. */
export const turnRound = (visit: Visit): Visit =>
  visit.stroke.closed ? visit : { ...visit, from: otherEnd(visit) }

/** The stroke with its points in the order the pen passes them. */
export function asDrawn({ stroke, from }: Visit): Stroke {
  if (from === 0) return stroke
  const points = stroke.closed
    ? [...stroke.points.slice(from), ...stroke.points.slice(0, from)]
    : stroke.points.toReversed()
  return { ...stroke, points }
}
