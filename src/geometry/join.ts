import type { Point, Stroke } from '../core/types'
import { requireAtLeast } from './checks'
import { createNearIndex } from './nearby'
import { between, distance, makeStroke, strokeLength } from './points'

/** Ends at most this far apart, mm, are joined. */
const JOIN_GAP = 0.1
/** From 1 to 1.1 is a rounding error more than 0.1, and still counts as 0.1. */
const ROUNDING = 1e-9
/** A line's direction at its end is taken over this length, mm. In a scan the last step alone can point anywhere. */
const HEADING_REACH = 1
/** What a gap of 1 mm weighs against direction: so little that it only decides between lines about equally straight. */
const GAP_WEIGHT = 0.1
/**
 * Up to this many gaps long a line counts as a piece of a finely cut one. Its true neighbour is then no further off than
 * a share of its length, while the piece after that one can lie within the gap as well.
 */
const PIECE_GAPS = 2
const PIECE_SHARE = 1 / 4
const NOBODY = -1

/** One end of an open line. Stroke number n has the ends 2n, at its first point, and 2n + 1, at its last. */
interface End {
  readonly id: number
  readonly at: Point
  /** Unit vector in the direction the line runs out at this end. */
  readonly heading: Point
  readonly lineLength: number
  readonly pen: number
}

/** Lines that are drawn without lifting the pen. */
interface Chain {
  /** The end at which the pen enters each line, in drawing order. */
  readonly entries: readonly number[]
  readonly closed: boolean
}

const strokeOf = (end: number): number => end >> 1
const otherEnd = (end: number): number => end ^ 1
const isFirstPoint = (end: number): boolean => end % 2 === 0

/**
 * Links open lines whose ends lie within `maxGap` of each other, turning lines round where needed. Where
 * several ends meet, the pair that continues straightest is linked first. Dots, closed strokes and lines
 * without a partner come back as they are.
 */
export function joinStrokes(strokes: readonly Stroke[], maxGap: number = JOIN_GAP): readonly Stroke[] {
  requireAtLeast('maxGap', maxGap, 0)
  const partners = pairEnds(strokes, maxGap)
  const drawn = new Set<number>()
  const joined: Stroke[] = []
  strokes.forEach((stroke, index) => {
    if (drawn.has(index)) return
    const chain = chainThrough(index, partners)
    for (const entry of chain.entries) drawn.add(strokeOf(entry))
    joined.push(chain.closed || chain.entries.length > 1 ? drawChain(chain, strokes, stroke.pen) : stroke)
  })
  return joined
}

/** Which ends may be linked, and how far apart, mm, such a pair can lie. */
interface Round {
  readonly mayMeet: (a: End, b: End) => boolean
  readonly reach: number
}

/** Decides which ends meet. Entry number `id` is the end that end `id` is linked to, or NOBODY. */
function pairEnds(strokes: readonly Stroke[], maxGap: number): readonly number[] {
  const ends = strokes.flatMap((stroke, index) => (isOpenLine(stroke) ? endsOf(stroke, index) : []))
  const partners = Array.from({ length: 2 * strokes.length }, () => NOBODY)
  const rounds: readonly Round[] = [
    { mayMeet: (a, b) => arePieces(a, b, maxGap), reach: PIECE_SHARE * PIECE_GAPS * maxGap },
    { mayMeet: (a, b) => canMeet(a, b, maxGap), reach: maxGap },
  ]
  for (const round of rounds) linkEnds(ends.filter(({ id }) => partners[id] === NOBODY), partners, round)
  return partners
}

/** Links whichever of the free ends choose each other, and notes it in `partners`. */
function linkEnds(ends: readonly End[], partners: number[], { mayMeet, reach }: Round): void {
  const index = createNearIndex(reach)
  ends.forEach(({ at }, i) => index.add([at.x, at.y], i))

  const bestFor = (end: End): End | null => {
    let best: End | null = null
    let leastBend = Infinity
    for (const i of index.near([end.at.x, end.at.y])) {
      const other = ends[i]
      if (partners[other.id] !== NOBODY || !mayMeet(end, other)) continue
      const bend = bendBetween(end, other)
      // The lower id settles a tie, so that two ends never keep passing each other by.
      if (bend < leastBend || (best !== null && bend === leastBend && other.id < best.id)) {
        best = other
        leastBend = bend
      }
    }
    return best
  }

  for (const end of ends) {
    while (partners[end.id] === NOBODY) {
      const pair = findMutualChoice(end, bestFor)
      if (pair === null) break
      const [a, b] = pair
      partners[a.id] = b.id
      partners[b.id] = a.id
    }
  }
}

/**
 * Goes from an end to its best choice, on to that one's best choice, and so on, until two ends choose
 * each other. Every step bends less than the one before, so it cannot go round in circles. Linking only
 * mutual choices keeps a side branch from breaking up a straight crossing because it came first.
 */
function findMutualChoice(start: End, bestFor: (end: End) => End | null): readonly [End, End] | null {
  let from = start
  let to = bestFor(from)
  while (to !== null) {
    const next = bestFor(to)
    if (next === from) return [from, to]
    from = to
    to = next
  }
  return null
}

const isOpenLine = ({ points, closed }: Stroke): boolean => !closed && points.length > 1

function endsOf(stroke: Stroke, index: number): readonly End[] {
  const { points, pen } = stroke
  const lineLength = strokeLength(stroke)
  return [points.toReversed(), points].map((path, side) => ({
    id: 2 * index + side,
    at: path[path.length - 1],
    heading: headingAtEnd(path),
    lineLength,
    pen,
  }))
}

function headingAtEnd(points: readonly Point[]): Point {
  const end = points[points.length - 1]
  let from = end
  let left = HEADING_REACH
  for (let i = points.length - 2; i >= 0 && left > 0; i--) {
    const step = distance(from, points[i])
    from = step > left ? between(from, points[i], left / step) : points[i]
    left -= step
  }
  const length = distance(from, end)
  return length > 0 ? { x: (end.x - from.x) / length, y: (end.y - from.y) / length } : { x: 0, y: 0 }
}

/** The tests are written so that a coordinate that is not a number never matches anything. */
function canMeet(a: End, b: End, maxGap: number): boolean {
  const isWithinReach = distance(a.at, b.at) <= maxGap + ROUNDING
  if (!isWithinReach || a.id === b.id || a.pen !== b.pen) return false
  // The two ends of a tiny line are close only because it is tiny. That does not make it a loop.
  return otherEnd(a.id) !== b.id || a.lineLength > PIECE_GAPS * maxGap
}

/** Whether one of two ends that meet belongs to a piece, and they touch as closely as pieces do. */
function arePieces(a: End, b: End, maxGap: number): boolean {
  const shorter = Math.min(a.lineLength, b.lineLength)
  return shorter < PIECE_GAPS * maxGap && canMeet(a, b, PIECE_SHARE * shorter)
}

/** How sharply the pen turns from one line into the other: -1 is straight on, 1 right back. A gap adds a little. */
const bendBetween = (a: End, b: End): number =>
  a.heading.x * b.heading.x + a.heading.y * b.heading.y + GAP_WEIGHT * distance(a.at, b.at)

function chainThrough(index: number, partners: readonly number[]): Chain {
  // Back to where the chain begins, or once round if it is a loop. The given line keeps its direction.
  let first = 2 * index
  while (partners[first] !== NOBODY) {
    first = otherEnd(partners[first])
    if (first === 2 * index) break
  }
  const entries = [first]
  let next = partners[otherEnd(first)]
  while (next !== NOBODY && next !== first) {
    entries.push(next)
    next = partners[otherEnd(next)]
  }
  return { entries, closed: next === first }
}

function drawChain({ entries, closed }: Chain, strokes: readonly Stroke[], pen: number): Stroke {
  const path = entries.flatMap((entry) => {
    const { points } = strokes[strokeOf(entry)]
    return isFirstPoint(entry) ? points : points.toReversed()
  })
  return makeStroke(path, closed, pen)
}
