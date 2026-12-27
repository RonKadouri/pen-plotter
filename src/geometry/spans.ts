import type { FillRule, Point } from '../core/types'
import type { Edge } from './boundary'
import { SAME_POINT } from './points'

/** A stretch of a straight line that lies inside a shape. */
export interface Span {
  readonly from: number
  readonly to: number
}

/** Where a straight line meets an outline. */
export interface Crossing {
  /** How far along the line. */
  readonly x: number
  /** Which way the outline runs there: 1 to the one side of the line, -1 to the other. */
  readonly direction: number
}

/**
 * What is left between two areas counts from this length on, mm. A narrower strip lies under the ink of the two
 * outlines, or is only there because two curves that should be one were rounded differently.
 */
const NARROWEST_STRIP = 0.2

export const edgesOf = (outline: readonly Point[]): readonly Edge[] =>
  outline.map((a, i) => ({ a, b: outline[(i + 1) % outline.length] }))

export const xAtHeight = ({ a, b }: Edge, y: number): number => a.x + ((y - a.y) * (b.x - a.x)) / (b.y - a.y)

/** The stretches inside the shape, from left to right, never touching each other. */
export function spansInside(crossings: readonly Crossing[], fill: FillRule): readonly Span[] {
  const sorted = crossings.toSorted((a, b) => a.x - b.x)
  const spans: Span[] = []
  let winding = 0
  for (let i = 1; i < sorted.length; i++) {
    winding += sorted[i - 1].direction
    const isInside = fill === 'evenodd' ? i % 2 === 1 : winding !== 0
    if (isInside) spans.push({ from: sorted[i - 1].x, to: sorted[i].x })
  }
  return withoutSeams(spans)
}

/** Where two filled parts share an edge or overlap there is no gap to stop at, so the line runs on. */
function withoutSeams(spans: readonly Span[]): readonly Span[] {
  const whole: Span[] = []
  for (const span of spans) {
    const last = whole.at(-1)
    if (last && span.from - last.to <= SAME_POINT) whole[whole.length - 1] = { from: last.from, to: span.to }
    else whole.push(span)
  }
  return whole
}

/** What is left of `spans` where `hidden` lies on top. Both run from left to right. */
export function withoutSpans(
  spans: readonly Span[],
  hidden: readonly Span[],
  narrowest: number = NARROWEST_STRIP,
): readonly Span[] {
  if (hidden.length === 0) return spans
  const left: Span[] = []
  let next = 0
  for (const span of spans) {
    while (next < hidden.length && hidden[next].to <= span.from) next++
    let from = span.from
    let isCut = false
    for (let i = next; i < hidden.length && hidden[i].from < span.to; i++) {
      if (hidden[i].from - from >= narrowest) left.push({ from, to: hidden[i].from })
      from = hidden[i].to
      isCut = true
    }
    if (!isCut) left.push(span)
    else if (span.to - from >= narrowest) left.push({ from, to: span.to })
  }
  return left
}
