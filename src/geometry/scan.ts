import type { Bounds, FillRule, Point } from '../core/types'
import type { Edge } from './boundary'
import { createBoxFinder } from './boxFinder'
import { boundsOf } from './points'
import type { Region } from './region'
import { uncovered } from './region'
import { edgesOf, spansInside, xAtHeight } from './spans'
import type { Crossing, Span } from './spans'

/** One hatch line's height, with rows running along x and following each other upwards in y. */
export interface Row {
  readonly y: number
  /** From left to right, never touching each other. */
  readonly spans: readonly Span[]
  /** The outlines between the row before and this one, cut off at both: of the shape, and of what lies on top of it. */
  readonly edges: readonly Edge[]
}

/** Keeps lines this far, mm, off the outline, out of reach of rounding and far below what the file can express. */
const HAIR = 0.001
/** Closer to the far edge than this share of the spacing, the last line would only double the outline. */
const EDGE_SHARE = 1 / 8
/** An outline further off, mm, than this from both ends of a turn is of no interest to it. More than a pen line is wide. */
const MARGIN = 1
/** Only a shape tens of metres high needs more. */
const MAX_ROWS = 100_000

/** Cuts a shape into rows `spacing` apart, without what `covers` hide. Every outline counts as closed. */
export function scanRows(
  outlines: readonly (readonly Point[])[],
  fill: FillRule,
  spacing: number,
  covers: readonly Region[] = [],
): readonly Row[] {
  const box = boundsOf(outlines.flat())
  if (box === null) return []
  const heights = rowHeights(box, spacing)
  const crossings: Crossing[][] = heights.map(() => [])
  const edges: Edge[][] = heights.map(() => [])

  for (const edge of outlines.flatMap(edgesOf)) {
    const low = Math.min(edge.a.y, edge.b.y)
    const high = Math.max(edge.a.y, edge.b.y)
    // Reaches one row too far on both sides, because rounding can misplace an edge that ends on a row.
    const first = Math.max(0, Math.floor((low - box.minY) / spacing) - 1)
    const last = Math.min(heights.length - 1, Math.ceil((high - box.minY) / spacing))
    for (let row = first; row <= last; row++) {
      const y = heights[row]
      // A corner on a row belongs to the piece above it only, so it is counted once and never twice.
      if (low <= y && y < high) crossings[row].push(crossingAt(edge, y))
      if (row > 0 && low <= y && high >= heights[row - 1]) edges[row].push(cutBetween(edge, heights[row - 1], y))
    }
  }
  const coversIn = createBoxFinder(covers, ({ box: around }) => around)
  const spansOf = heights.map((y, row) => {
    const whole = spansInside(crossings[row], fill)
    return whole.length === 0 ? whole : offTheOutline(uncovered(whole, coversIn(reachOf(whole, y, y)), y))
  })
  return heights.map((y, row) => {
    const [before, spans] = [spansOf[row - 1] ?? [], spansOf[row]]
    // Without a line in both rows there is no turn that an edge could be in the way of.
    if (spans.length === 0 || before.length === 0) return { y, spans, edges: [] }
    const strip = reachOf([...before, ...spans], heights[row - 1], y)
    const ofCovers = coversIn(strip).flatMap(({ edgesIn }) => edgesIn(strip))
    return { y, spans, edges: [...edges[row], ...ofCovers.map((edge) => cutBetween(edge, strip.minY, y))] }
  })
}

/** The part of the strip between two rows that the pen may get to when it draws these lines and the turns between them. */
const reachOf = (spans: readonly Span[], bottom: number, top: number): Bounds => ({
  minX: spans.reduce((least, { from }) => Math.min(least, from), Infinity) - MARGIN,
  minY: bottom,
  maxX: spans.reduce((most, { to }) => Math.max(most, to), -Infinity) + MARGIN,
  maxY: top,
})

/**
 * The first row lies one spacing in from the edge, so it does not double the outline. In artwork drawn on a
 * grid other edges would then lie exactly on a row, and a zigzag stops where it touches one. Hence the hair.
 */
function rowHeights({ minY, maxY }: Bounds, spacing: number): readonly number[] {
  const count = Math.floor((maxY - minY) / spacing - EDGE_SHARE)
  if (count > MAX_ROWS) throw new RangeError(`a shape ${maxY - minY} mm high is too large to hatch every ${spacing} mm`)
  return Array.from({ length: Math.max(0, count) }, (_, i) => minY + (i + 1) * spacing + HAIR)
}

const crossingAt = (edge: Edge, y: number): Crossing => ({
  x: xAtHeight(edge, y),
  direction: edge.b.y > edge.a.y ? 1 : -1,
})

/** Cut pieces are narrow, which keeps the search for edges near a turn short. */
function cutBetween(edge: Edge, bottom: number, top: number): Edge {
  const cut = (end: Point): Point => {
    const y = Math.min(top, Math.max(bottom, end.y))
    return y === end.y ? end : { x: xAtHeight(edge, y), y }
  }
  return { a: cut(edge.a), b: cut(edge.b) }
}

const offTheOutline = (spans: readonly Span[]): readonly Span[] =>
  spans.map(({ from, to }) => ({ from: from + HAIR, to: to - HAIR })).filter(({ from, to }) => to > from)
