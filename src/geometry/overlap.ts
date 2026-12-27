import type { Bounds } from '../core/types'

/** The drawing is divided into this many cells each way. */
const CELLS = 64
/** A box over more cells than this is not sorted into them. There are few such boxes, and each is soon looked at. */
const MOST_CELLS = 64

interface Reach {
  readonly left: number
  readonly low: number
  readonly width: number
  readonly count: number
}

export const isOverlapping = (a: Bounds, b: Bounds): boolean =>
  a.minX < b.maxX && b.minX < a.maxX && a.minY < b.maxY && b.minY < a.maxY

const around = (a: Bounds, b: Bounds): Bounds => ({
  minX: Math.min(a.minX, b.minX),
  minY: Math.min(a.minY, b.minY),
  maxX: Math.max(a.maxX, b.maxX),
  maxY: Math.max(a.maxY, b.maxY),
})

/**
 * Finds the boxes that share an area with another one, without looking at all of them each time. They are named by
 * their place in the list and come back in that order. An entry without a box is never found.
 */
export function createOverlapFinder(boxes: readonly (Bounds | null)[]): (box: Bounds) => readonly number[] {
  const all = boxes.reduce((sum, box) => (sum && box ? around(sum, box) : (sum ?? box)), null)
  if (all === null) return () => []
  const cellOf = (value: number, from: number, to: number): number =>
    Math.min(CELLS - 1, Math.max(0, Math.floor(((value - from) / (to - from || 1)) * CELLS)))
  /** The columns and rows of cells that a box reaches into. */
  const reachOf = ({ minX, minY, maxX, maxY }: Bounds): Reach => {
    const [left, right] = [minX, maxX].map((x) => cellOf(x, all.minX, all.maxX))
    const [low, high] = [minY, maxY].map((y) => cellOf(y, all.minY, all.maxY))
    return { left, low, width: right - left + 1, count: (right - left + 1) * (high - low + 1) }
  }
  const cellsOf = ({ left, low, width, count }: Reach): readonly number[] =>
    Array.from({ length: count }, (_, i) => (low + Math.floor(i / width)) * CELLS + left + (i % width))

  const everything: number[] = []
  const large: number[] = []
  const reaches = boxes.map((box) => box && reachOf(box))
  const cells = new Map<number, number[]>()
  reaches.forEach((reach, id) => {
    if (reach === null) return
    everything.push(id)
    if (reach.count > MOST_CELLS) large.push(id)
    else {
      for (const cell of cellsOf(reach)) {
        const ids = cells.get(cell)
        if (ids) ids.push(id)
        else cells.set(cell, [id])
      }
    }
  })

  const isFound = (box: Bounds, id: number): boolean => isOverlapping(box, boxes[id] ?? box)
  /** Two boxes can share many cells. Only the first of these, to the left and low, counts. */
  const isFirstCell = (cell: number, one: Reach, other: Reach | null): boolean =>
    other !== null && cell === Math.max(one.low, other.low) * CELLS + Math.max(one.left, other.left)

  return (box) => {
    const reach = reachOf(box)
    if (reach.count > MOST_CELLS && reach.count > everything.length / 4) return everything.filter((id) => isFound(box, id))
    const found = large.filter((id) => isFound(box, id))
    for (const cell of cellsOf(reach)) {
      for (const id of cells.get(cell) ?? []) if (isFound(box, id) && isFirstCell(cell, reach, reaches[id])) found.push(id)
    }
    return found.sort((a, b) => a - b)
  }
}
