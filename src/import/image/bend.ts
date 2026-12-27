import type { Point } from '../../core/types'
import type { Line } from './straight'
import { distanceBetween, distanceToLine } from './straight'

/**
 * How badly two straight arms explain a row of points, compared with one smooth curve. Well below 1 the
 * points show a corner. A curve gives 1 or more, and so does a straight line, which either explains as well.
 */
export function cornerMisfit(points: readonly Point[], before: Line, after: Line): number {
  const fromArms = points.map((point) => Math.min(distanceToLine(point, before), distanceToLine(point, after)))
  return (rootMeanSquare(fromArms) + ROUNDING) / (strayFromCurve(points) + ROUNDING)
}

/** Below this many pixels a difference says nothing. */
const ROUNDING = 1e-6

const rootMeanSquare = (values: readonly number[]): number =>
  Math.sqrt(values.reduce((sum, value) => sum + value * value, 0) / values.length)

/** How far the points lie from the best smooth curve, in pixels: x and y each a parabola of the way travelled. */
export function strayFromCurve(points: readonly Point[]): number {
  let way = 0
  const travelled = points.map((point, i) => (way += i === 0 ? 0 : distanceBetween(points[i - 1], point)))
  const shapes = [travelled.map(() => 1), travelled, travelled.map((length) => length * length)]
  const basis = shapes.reduce<readonly (readonly number[])[]>((known, shape) => {
    const rest = withoutPartsAlong(known, shape)
    const size = rootMeanSquare(rest) * Math.sqrt(rest.length)
    return size === 0 ? known : [...known, rest.map((value) => value / size)]
  }, [])
  const strayX = rootMeanSquare(withoutPartsAlong(basis, points.map(({ x }) => x)))
  const strayY = rootMeanSquare(withoutPartsAlong(basis, points.map(({ y }) => y)))
  return Math.hypot(strayX, strayY)
}

/** What is left of `values` after taking out everything the directions in `basis` can explain. */
const withoutPartsAlong = (basis: readonly (readonly number[])[], values: readonly number[]): readonly number[] =>
  basis.reduce((rest, direction) => {
    const share = rest.reduce((sum, value, i) => sum + value * direction[i], 0)
    return rest.map((value, i) => value - share * direction[i])
  }, values)
