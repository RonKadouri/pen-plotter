import type { Point, Stroke } from '../core/types'

/** A kilometre. A coordinate beyond this is a broken number, not a place on the paper. */
const MAX_COORDINATE = 1_000_000

/** False for NaN too, because every comparison with NaN is false. */
const isUsable = ({ x, y }: Point): boolean => Math.abs(x) <= MAX_COORDINATE && Math.abs(y) <= MAX_COORDINATE

export function checkStart(start: Point): void {
  if (!isUsable(start)) throw new RangeError('The starting point has a coordinate that is not a usable number')
}

/** No search ever finds a stroke at NaN, so without this check it would quietly go missing. */
export function checkStrokes(strokes: readonly Stroke[]): void {
  strokes.forEach(({ points }, index) => {
    const name = `Stroke ${index + 1}`
    if (points.length === 0) throw new RangeError(`${name} has no points`)
    if (!points.every(isUsable)) throw new RangeError(`${name} has a coordinate that is not a usable number`)
  })
}
