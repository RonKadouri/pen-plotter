import type { HatchOptions, Point, Stroke } from '../core/types'
import { createBoundary } from './boundary'
import type { Boundary } from './boundary'
import { requireAtLeast } from './checks'
import { isLongEnough } from './clean'
import { createFinder } from './finder'
import { createOverlapFinder } from './overlap'
import { between, boundsOf, distance } from './points'
import { createRegion, largestFirst } from './region'
import type { Region } from './region'
import { scanRows } from './scan'
import type { Row } from './scan'
import type { PlacedShape } from './shapes'

/** Lines closer than this, mm, would only soak the paper. The spec starts at 0.4. */
const FINEST_SPACING = 0.05
/** A turn of up to this many spacings passes for a part of the hatching. A longer one has to hide under the outline. */
const SHORT_TURN = 2
/** How far along the row a turn may reach, in spacings. Enough to draw any circle that fits on the bed in one go. */
const LONGEST_TURN = 10
/** Half a pen line, mm. The outline's own ink covers whatever lies this close to it. */
const COVERED = 0.2
/**
 * How far, mm, a turn is pulled in from the outline. At first not at all. Where the outline bulges into the
 * turn that is not enough, and as far as the outline's ink reaches nobody sees the difference.
 */
const TURN_INSETS = [0, COVERED]

/** A hatch line, and the one the pen drew just before it without lifting. */
interface HatchLine {
  readonly start: Point
  readonly end: Point
  readonly before: HatchLine | null
}

/** One of the ways to draw a line. */
interface Pass {
  readonly line: HatchLine
  /** The line's place in its row. A line can be drawn only once, whichever way. */
  readonly id: number
}

/** The pen's way from the end of one line to the start of a line in the next row. */
interface Turn {
  readonly from: Pass
  readonly to: Pass
  readonly length: number
}

interface DrawnRow {
  readonly lines: readonly HatchLine[]
  /** Lines of the row before that no line of this row goes on from. */
  readonly finished: readonly HatchLine[]
}

/**
 * Fills shapes with parallel lines on the paper. Neighbouring lines are linked into a zigzag wherever a turn
 * between them stays inside the shape and does not show. A shape without a fill is skipped, and so is every part
 * of a shape that a later one hides.
 */
export function hatchShapes(shapes: readonly PlacedShape[], { angleDeg, spacing }: HatchOptions): readonly Stroke[] {
  requireAtLeast('hatch spacing', spacing, FINEST_SPACING)
  if (!Number.isFinite(angleDeg)) throw new RangeError(`hatch angle must be a number, got ${angleDeg}`)
  const { toRows, toPaper } = createFrame(angleDeg)

  const outlines = shapes.map(({ strokes, area }) => outlinesOf(area ?? strokes).map((points) => points.map(toRows)))
  const coversOf = createCoverFinder(shapes.map(({ fill, cover = fill }, i) => (cover ? createRegion(outlines[i], cover) : null)))

  return shapes.flatMap(({ fill }, i) => {
    if (fill === null) return []
    return linkRows(scanRows(outlines[i], fill, spacing, coversOf(outlines[i], i)), spacing)
      .map((last): Stroke => ({ points: pointsUpTo(last).map(toPaper), closed: false, pen: 0 }))
      .filter(isLongEnough)
  })
}

const outlinesOf = (strokes: readonly Stroke[]): readonly (readonly Point[])[] =>
  strokes.map(({ points }) => points).filter((points) => points.length > 2)

/** Finds what lies on top of a shape: the areas that come after it and hide. */
function createCoverFinder(
  regions: readonly (Region | null)[],
): (outlines: readonly (readonly Point[])[], place: number) => readonly Region[] {
  const overlapping = createOverlapFinder(regions.map((region) => region?.box ?? null))
  return (outlines, place) => {
    const box = boundsOf(outlines.flat())
    if (box === null) return []
    return largestFirst(overlapping(box).flatMap((id) => (id > place ? (regions[id] ?? []) : [])))
  }
}

/** Turns the paper so that hatch lines run along x, and back. */
function createFrame(angleDeg: number): { toRows: (point: Point) => Point; toPaper: (point: Point) => Point } {
  const cos = Math.cos((angleDeg * Math.PI) / 180)
  const sin = Math.sin((angleDeg * Math.PI) / 180)
  return {
    toRows: ({ x, y }) => ({ x: x * cos + y * sin, y: y * cos - x * sin }),
    toPaper: ({ x, y }) => ({ x: x * cos - y * sin, y: x * sin + y * cos }),
  }
}

/** Links the lines of all rows. Each result is the last line of a zigzag. */
function linkRows(rows: readonly Row[], spacing: number): readonly HatchLine[] {
  const zigzags: HatchLine[] = []
  let previous: readonly HatchLine[] = []
  for (const row of rows) {
    const { lines, finished } = drawRow(row, previous, spacing)
    for (const line of finished) zigzags.push(line)
    previous = lines
  }
  return [...zigzags, ...previous]
}

/** Draws one row. The shortest turns come first, so that no line takes the turn that a nearer one needs. */
function drawRow({ y, spans, edges }: Row, previous: readonly HatchLine[], spacing: number): DrawnRow {
  const boundary = createBoundary(edges)
  const lines = spans.map(({ from, to }): HatchLine => ({ start: { x: from, y }, end: { x: to, y }, before: null }))
  const used = new Set<number>()
  for (const { from, to } of turnsBetween(previous, lines, LONGEST_TURN * spacing)) {
    if (used.has(from.id) || lines[to.id].before !== null) continue
    const linked = linkLines(from.line, to.line, boundary, SHORT_TURN * spacing)
    if (linked === null) continue
    used.add(from.id)
    lines[to.id] = linked
  }
  return { lines, finished: previous.filter((_, id) => !used.has(id)) }
}

/**
 * Every turn from one row to the next that reaches no further than `reach` along the row, the shortest first.
 * The pen turns round at the side where it arrived. Going back to the other side first would draw a slanted
 * line across the shape.
 */
function turnsBetween(previous: readonly HatchLine[], next: readonly HatchLine[], reach: number): readonly Turn[] {
  const passesEndingIn = createFinder(previous.flatMap(passes), ({ line }) => line.end.x)
  return next
    .flatMap(passes)
    .flatMap((to) => {
      const { start } = to.line
      return passesEndingIn(start.x - reach, start.x + reach)
        .filter((from) => runsLeft(from.line) !== runsLeft(to.line))
        .map((from): Turn => ({ from, to, length: distance(from.line.end, start) }))
    })
    .sort((a, b) => a.length - b.length)
}

const runsLeft = ({ start, end }: HatchLine): boolean => end.x < start.x

/** The ways a line can still be drawn: both, unless another line comes before it. */
const passes = (line: HatchLine, id: number): readonly Pass[] =>
  line.before === null ? [{ line, id }, { line: turnedRound(line), id }] : [{ line, id }]

const turnedRound = ({ start, end }: HatchLine): HatchLine => ({ start: end, end: start, before: null })

/** `next` drawn right after `last`, or null when every turn between them would leave the shape or catch the eye. */
function linkLines(last: HatchLine, next: HatchLine, boundary: Boundary, shortTurn: number): HatchLine | null {
  for (const inset of TURN_INSETS) {
    const end = pulledIn(last.end, last.start, inset)
    const start = pulledIn(next.start, next.end, inset)
    // Both ends lie inside the shape, so a turn that meets no part of the outline lies inside as well.
    if (boundary.isCrossed(end, start)) continue
    if (distance(end, start) <= shortTurn || isCovered(end, start, boundary)) {
      return { start, end: next.end, before: { ...last, end } }
    }
  }
  return null
}

/** True when the outline runs along the whole turn from `a` to `b`. */
const isCovered = (a: Point, b: Point, { isNear }: Boundary): boolean =>
  [1, 2, 3, 4, 5, 6, 7].every((eighth) => isNear(between(a, b, eighth / 8), COVERED))

/** Moves the end of a line back along it, at most to its middle. */
const pulledIn = (end: Point, otherEnd: Point, inset: number): Point =>
  between(end, otherEnd, Math.min(0.5, inset / distance(end, otherEnd)))

function pointsUpTo(last: HatchLine): readonly Point[] {
  const points: Point[] = []
  for (let line: HatchLine | null = last; line !== null; line = line.before) points.push(line.end, line.start)
  return points.reverse()
}
