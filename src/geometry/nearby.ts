import { SAME_POINT } from './points'

/**
 * Finds positions that lie close together without comparing every pair. A position is a list of numbers,
 * two for a point or four for a box, and close means that no number differs by more than the radius.
 */
export interface NearIndex {
  readonly add: (position: readonly number[], id: number) => void
  /** Every id within the radius, and perhaps some a little beyond it: the caller still has to measure. */
  readonly near: (position: readonly number[]) => readonly number[]
}

/** Cells are this many radii wide. Most lookups then need one cell, and a cell still holds few ids. */
const CELL_RADII = 8
/** For a radius of zero, mm. */
const SMALLEST_CELL = 0.01

export function createNearIndex(radius: number): NearIndex {
  const cellSize = Math.max(SMALLEST_CELL, CELL_RADII * radius)
  const reach = radius + SAME_POINT
  const cellOf = (value: number): number => Math.floor(value / cellSize)
  const buckets = new Map<string, number[]>()

  // Two values on either side of a cell border can be neighbours, so near a border both cells count.
  const cellsAround = (value: number): readonly number[] => {
    const [low, high] = [cellOf(value - reach), cellOf(value + reach)]
    return low === high ? [low] : [low, high]
  }
  const keysAround = (position: readonly number[]): readonly string[] =>
    position.reduce<readonly string[]>(
      (keys, value) => cellsAround(value).flatMap((cell) => keys.map((key) => `${key}${cell},`)),
      [''],
    )

  return {
    add: (position, id) => {
      const key = position.map((value) => `${cellOf(value)},`).join('')
      const bucket = buckets.get(key)
      if (bucket) bucket.push(id)
      else buckets.set(key, [id])
    },
    near: (position) => keysAround(position).flatMap((key) => buckets.get(key) ?? []),
  }
}
