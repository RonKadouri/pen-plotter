import type { Point } from '../core/types'
import { distance } from './distance'

interface Found {
  readonly index: number
  readonly away: number
}

/** Points that lie between two x values. Two lists side by side, in rising order of y. */
interface Column {
  readonly left: number
  readonly right: number
  readonly members: number[]
  readonly ys: number[]
}

/** The place of the first value, in a rising list, that is not below the wanted one. */
function firstNotBelow(values: readonly number[], wanted: number): number {
  let low = 0
  let high = values.length
  while (low < high) {
    const middle = (low + high) >> 1
    if (values[middle] < wanted) low = middle + 1
    else high = middle
  }
  return low
}

function toColumn(members: readonly number[], points: readonly Point[]): Column {
  const byY = members.toSorted((a, b) => points[a].y - points[b].y)
  return {
    left: points[members[0]].x,
    right: points[members[members.length - 1]].x,
    members: byY,
    ys: byY.map((index) => points[index].y),
  }
}

/**
 * Finds the nearest few of many points without looking at them all.
 *
 * The points are dealt out from left to right over columns that hold equally many, and each column is ordered
 * by y. A search starts at the target and moves outwards until nothing nearer can follow. Square cells of a
 * fixed size would do for an even drawing, but they slow to a crawl when most of its lines crowd into a few
 * of them. These columns just get narrower there.
 *
 * A point is known by its index in the list the columns were made from.
 */
export class PointColumns {
  private readonly points: readonly Point[]
  private readonly columns: readonly Column[]
  /** Where each column ends, to find the one a target falls in. */
  private readonly rights: readonly number[]
  /** The number of the column that holds each point. */
  private readonly homes: Int32Array

  constructor(points: readonly Point[]) {
    const byX = points.map((_, index) => index).sort((a, b) => points[a].x - points[b].x)
    // As many columns as there are points in each, so neither crossing them nor searching one takes long.
    const size = Math.ceil(Math.sqrt(points.length))
    this.points = points
    this.homes = new Int32Array(points.length)
    byX.forEach((index, rank) => {
      this.homes[index] = Math.floor(rank / size)
    })
    this.columns = Array.from({ length: Math.ceil(points.length / size) }, (_, column) =>
      toColumn(byX.slice(column * size, (column + 1) * size), points),
    )
    this.rights = this.columns.map(({ right }) => right)
  }

  remove(index: number): void {
    const { members, ys } = this.columns[this.homes[index]]
    const place = members.indexOf(index)
    if (place < 0) return
    members.splice(place, 1)
    ys.splice(place, 1)
  }

  /**
   * The `count` points closest to the target, nearest first, out of those closer than `limit` that `accept`
   * lets through. Fewer when there are not that many.
   */
  nearest(
    target: Point,
    count: number,
    limit: number = Infinity,
    accept: (index: number) => boolean = () => true,
  ): readonly number[] {
    const found: Found[] = []
    // Only points nearer than this are still of interest.
    let radius = limit

    const offer = (index: number): void => {
      const away = distance(this.points[index], target)
      if (away >= radius || !accept(index)) return
      let place = Math.min(found.length, count - 1)
      for (; place > 0 && found[place - 1].away > away; place -= 1) found[place] = found[place - 1]
      found[place] = { index, away }
      if (found.length === count) radius = found[count - 1].away
    }

    const search = ({ members, ys }: Column): void => {
      const middle = firstNotBelow(ys, target.y)
      for (let up = middle; up < ys.length && ys[up] - target.y < radius; up += 1) offer(members[up])
      for (let down = middle - 1; down >= 0 && target.y - ys[down] < radius; down -= 1) offer(members[down])
    }

    const { columns } = this
    const home = firstNotBelow(this.rights, target.x)
    for (let next = home; next < columns.length && columns[next].left - target.x < radius; next += 1) {
      search(columns[next])
    }
    for (let next = home - 1; next >= 0 && target.x - columns[next].right < radius; next -= 1) {
      search(columns[next])
    }
    return found.map(({ index }) => index)
  }
}
