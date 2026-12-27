import type { Point } from '../core/types'
import { distance } from './distance'
import { PointColumns } from './pointColumns'
import { arrival, departure, turnRound } from './visit'
import type { Visit } from './visit'

/** Each end is tried with this many ends around it. Trying more of them hardly shortens the route further. */
const NEIGHBOUR_COUNT = 20

/** Smaller gains are rounding noise, and chasing them could go round in circles. */
const MIN_GAIN = 1e-6

/**
 * Work limit, in looks around an end. Drawings of 50,000 strokes settle well before it. It counts work and
 * not seconds, so a slow computer gives the same order as a fast one.
 */
const MAX_LOOKS = 4_000_000

/** Turning this many strokes round takes about as long as one look. */
const TURNED_PER_LOOK = 1000

/** Everything from the visit after gap `first` to the one before gap `second`, to be drawn the other way round. */
interface Turn {
  readonly first: number
  readonly second: number
}

/**
 * The order while it is being improved.
 *
 * Every visit has two ends, 2i where the pen comes down and 2i + 1 where it comes up, so `end ^ 1` is the
 * other end of the same stroke. Gap n is the way through the air to the visit at place n. The first visit
 * has no gap before it, and behind the last one there is a gap that leads nowhere and costs nothing.
 */
class Route {
  private readonly visits: readonly Visit[]
  private readonly ends: readonly Point[]
  private readonly columns: PointColumns
  /** For each place in the order, the end where the pen comes down. */
  private readonly entries: Int32Array
  /** For each visit, its place in the order. */
  private readonly places: Int32Array

  constructor(visits: readonly Visit[]) {
    this.visits = visits
    this.ends = visits.flatMap((visit) => [arrival(visit), departure(visit)])
    this.columns = new PointColumns(this.ends)
    // Nothing comes before the first visit, so there is no gap to trade beside its first end.
    this.columns.remove(0)
    this.entries = Int32Array.from(visits, (_, visit) => visit * 2)
    this.places = Int32Array.from(visits, (_, visit) => visit)
  }

  /** The ends on both sides of a gap: where the pen leaves and, unless it is the last gap, where it comes down. */
  endsBeside(gap: number): readonly number[] {
    const before = this.entries[gap - 1] ^ 1
    return gap < this.entries.length ? [before, this.entries[gap]] : [before]
  }

  /**
   * A turn that makes the route shorter, or null if there is none to be found from this end.
   *
   * Turning everything between two gaps replaces them by two new ones, from before to before and from after
   * to after. For the route to get shorter, one new gap has to be shorter than one old one. So for each
   * end it is enough to try the ends on the same side of their gap that are nearer than its own gap is wide.
   */
  findTurn(end: number): Turn | null {
    const gap = this.gapAt(end)
    const side = this.isEntry(end)
    const isOnSameSide = (other: number): boolean => other !== end && this.isEntry(other) === side
    const others = this.columns.nearest(this.ends[end], NEIGHBOUR_COUNT, this.width(gap), isOnSameSide)
    for (const other of others) {
      const otherGap = this.gapAt(other)
      const turn = { first: Math.min(gap, otherGap), second: Math.max(gap, otherGap) }
      if (this.gain(turn) > MIN_GAIN) return turn
    }
    return null
  }

  turn({ first, second }: Turn): void {
    for (let low = first, high = second - 1; low <= high; low += 1, high -= 1) {
      const entry = this.entries[low]
      this.put(low, this.entries[high] ^ 1)
      this.put(high, entry ^ 1)
    }
  }

  /** The visits in their new order. */
  arranged(): readonly Visit[] {
    return Array.from(this.entries, (entry) => {
      const visit = this.visits[entry >> 1]
      return entry % 2 === 0 ? visit : turnRound(visit)
    })
  }

  private put(place: number, entry: number): void {
    this.entries[place] = entry
    this.places[entry >> 1] = place
  }

  private isEntry(end: number): boolean {
    return this.entries[this.places[end >> 1]] === end
  }

  private gapAt(end: number): number {
    const place = this.places[end >> 1]
    return this.isEntry(end) ? place : place + 1
  }

  private width(gap: number): number {
    const [before, after] = this.endsBeside(gap)
    return after === undefined ? 0 : distance(this.ends[before], this.ends[after])
  }

  private gain({ first, second }: Turn): number {
    const [firstBefore, firstAfter] = this.endsBeside(first)
    const [secondBefore, secondAfter] = this.endsBeside(second)
    const beforeToBefore = distance(this.ends[firstBefore], this.ends[secondBefore])
    const afterToAfter = secondAfter === undefined ? 0 : distance(this.ends[firstAfter], this.ends[secondAfter])
    return this.width(first) + this.width(second) - beforeToBefore - afterToAfter
  }
}

/**
 * 2-opt: turns runs of strokes round, each stroke in them included, until no such turn shortens the way
 * through the air any more. The first visit stays first.
 */
export function untangle(visits: readonly Visit[], maxLooks: number = MAX_LOOKS): readonly Visit[] {
  const route = new Route(visits)
  const everyEnd = visits.flatMap((_, visit) => [visit * 2, visit * 2 + 1]).slice(1)
  let looks = 0
  let isSettled = false
  while (!isSettled && looks < maxLooks) {
    // The ends beside a turn go straight back into the queue, because the next turn is most likely there.
    // Without that a large drawing takes twice as long. But a turn can also open a way for an end further off
    // that was looked at before, so the route is only settled after looking at every end in vain.
    isSettled = true
    const waiting = [...everyEnd]
    for (let next = 0; next < waiting.length && looks < maxLooks; next += 1) {
      looks += 1
      const turn = route.findTurn(waiting[next])
      if (!turn) continue
      isSettled = false
      route.turn(turn)
      looks += (turn.second - turn.first) / TURNED_PER_LOOK
      waiting.push(...route.endsBeside(turn.first), ...route.endsBeside(turn.second))
    }
  }
  return route.arranged()
}
