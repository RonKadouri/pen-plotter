import type { Bounds } from '../core/types'
import type { Edge } from './boundary'

/** Finds the items whose box reaches into another one, sides included, in the order of the list. */
export type BoxFinder<T> = (box: Bounds) => readonly T[]

/** Items that are looked at one by one. Smaller groups take longer to go through than their items. */
const GROUP = 8
/** Every box is four numbers in a row: its left, low, right and high side. */
const SIDES = 4

const boxOfEdge = ({ a, b }: Edge): Bounds => ({
  minX: Math.min(a.x, b.x),
  minY: Math.min(a.y, b.y),
  maxX: Math.max(a.x, b.x),
  maxY: Math.max(a.y, b.y),
})

/** Makes a box larger where the item reaches further. */
function grow(sides: Float64Array, box: number, from: Float64Array, item: number): void {
  const at = box * SIDES
  const by = item * SIDES
  sides[at] = Math.min(sides[at], from[by])
  sides[at + 1] = Math.min(sides[at + 1], from[by + 1])
  sides[at + 2] = Math.max(sides[at + 2], from[by + 2])
  sides[at + 3] = Math.max(sides[at + 3], from[by + 3])
}

function sidesOf<T>(items: readonly T[], boxOf: (item: T) => Bounds): Float64Array {
  const sides = new Float64Array(items.length * SIDES)
  items.forEach((item, i) => {
    const { minX, minY, maxX, maxY } = boxOf(item)
    const at = i * SIDES
    sides[at] = minX
    sides[at + 1] = minY
    sides[at + 2] = maxX
    sides[at + 3] = maxY
  })
  return sides
}

/** The boxes around the items: the lowest from number `groups` on, and the one around number n and n + 1 at n / 2. */
function boxesAround(own: Float64Array, groups: number): Float64Array {
  const sides = new Float64Array(2 * groups * SIDES)
  for (let at = 0; at < sides.length; at++) sides[at] = at % SIDES < SIDES / 2 ? Infinity : -Infinity
  for (let i = 0; i < own.length / SIDES; i++) grow(sides, groups + Math.floor(i / GROUP), own, i)
  for (let group = 2 * groups - 1; group > 1; group--) grow(sides, group >> 1, sides, group)
  return sides
}

const reachesInto = (sides: Float64Array, box: number, { minX, minY, maxX, maxY }: Bounds): boolean => {
  const at = box * SIDES
  return sides[at] <= maxX && sides[at + 1] <= maxY && sides[at + 2] >= minX && sides[at + 3] >= minY
}

/**
 * Puts a box around every 8 items, around every two of those, and so on up to one around everything. Neighbours in
 * the list should lie close together, as they do along an outline. One large item then takes up only its own place,
 * and does not make every search look at all the others.
 */
export function createBoxFinder<T>(items: readonly T[], boxOf: (item: T) => Bounds): BoxFinder<T> {
  const own = sidesOf(items, boxOf)
  const groups = 2 ** Math.ceil(Math.log2(Math.max(1, items.length / GROUP)))
  const sides = boxesAround(own, groups)

  const collect = (group: number, box: Bounds, found: T[]): void => {
    if (!reachesInto(sides, group, box)) return
    if (group < groups) {
      collect(2 * group, box, found)
      collect(2 * group + 1, box, found)
      return
    }
    const first = (group - groups) * GROUP
    const end = Math.min(items.length, first + GROUP)
    for (let i = first; i < end; i++) if (reachesInto(own, i, box)) found.push(items[i])
  }
  return (box) => {
    const found: T[] = []
    collect(1, box, found)
    return found
  }
}

export const createEdgeFinder = (edges: readonly Edge[]): BoxFinder<Edge> => createBoxFinder(edges, boxOfEdge)
