import type { InkField } from './ink'

export interface MeasuredInk extends InkField {
  /** Distance from each ink cell to the nearest paper: about half the width of the line it is in. */
  readonly reach: Float32Array
}

/** Scratch space for one row: which cells are the nearest ones, and from where on. */
interface Envelope {
  readonly heights: Float64Array
  readonly nearest: Int32Array
  readonly from: Float64Array
}

/**
 * Distance in pixels from the centre of each ink cell to the centre of the nearest paper cell, zero on
 * paper. In the middle of a line that is half the line's width.
 *
 * Exact, after Felzenszwalb and Huttenlocher (2012): first along columns, then along rows. In a row, nothing
 * beyond the paper at either end of a run of ink can be nearer, so each run stands on its own.
 */
export function edgeDistance(field: InkField): Float32Array {
  const { stride, runs } = field
  const distance = distanceInColumns(field)
  const envelope: Envelope = {
    heights: new Float64Array(stride),
    nearest: new Int32Array(stride),
    from: new Float64Array(stride + 1),
  }
  for (let i = 0; i < runs.length; i += 2) spreadAlongRun(distance, runs[i] - 1, runs[i + 1], envelope)
  return distance
}

/** Distance to the nearest paper straight above or below: counted once on the way down and once on the way up. */
function distanceInColumns({ stride, values, runs }: InkField): Float32Array {
  const distance = new Float32Array(values.length)
  for (let i = 0; i < runs.length; i += 2) {
    for (let cell = runs[i]; cell < runs[i + 1]; cell++) distance[cell] = distance[cell - stride] + 1
  }
  for (let i = runs.length - 2; i >= 0; i -= 2) {
    for (let cell = runs[i]; cell < runs[i + 1]; cell++) {
      distance[cell] = Math.min(distance[cell], distance[cell + stride] + 1)
    }
  }
  return distance
}

/**
 * Replaces the column distances from `start` to `end`, both paper, by true distances. Seen from a cell
 * at `x`, the paper above or below cell `i` is sqrt((x - i)^2 + height(i)) away: one parabola per cell, of
 * which only the lowest at each place matters.
 */
function spreadAlongRun(distance: Float32Array, start: number, end: number, envelope: Envelope): void {
  const { heights, nearest, from } = envelope
  const length = end - start
  for (let i = 0; i <= length; i++) heights[i] = distance[start + i] ** 2

  let last = 0
  nearest[0] = 0
  from[0] = -Infinity
  for (let i = 1; i <= length; i++) {
    let crossing = crossingOf(heights, nearest[last], i)
    while (crossing <= from[last]) crossing = crossingOf(heights, nearest[--last], i)
    nearest[++last] = i
    from[last] = crossing
  }
  from[last + 1] = Infinity

  let current = 0
  for (let x = 1; x < length; x++) {
    while (from[current + 1] < x) current++
    const across = x - nearest[current]
    distance[start + x] = Math.sqrt(across * across + heights[nearest[current]])
  }
}

/** Where the parabola of cell `right` drops below that of cell `left`. */
const crossingOf = (heights: Float64Array, left: number, right: number): number =>
  (heights[right] + right * right - heights[left] - left * left) / (2 * (right - left))
