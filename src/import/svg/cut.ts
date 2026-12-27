import type { FillRule, Point, Segment, SubPath } from '../../core/types'
import type { Crossing, Span } from '../../geometry/spans'
import { spansInside } from '../../geometry/spans'
import type { Matrix } from './matrix'
import { applyMatrix } from './matrix'
import { allPoints, extentOf } from './outline'
import type { Size } from './viewport'

/** One side of a window that contents are cut off at. Points on the inner side have a positive distance to it. */
export interface Border {
  /** Of length one, pointing inwards. */
  readonly inwards: Point
  /** How far the border lies from the origin, along `inwards`. */
  readonly offset: number
}

/** A piece of a subpath that lies on one side of a border. */
interface Piece {
  readonly from: Point
  readonly segment: Segment
  readonly isInside: boolean
}

/** Windows are this much larger, mm, so that a line drawn exactly along the border stays whole. */
const MARGIN = 1e-7
/** Anything shorter or thinner, mm, only touches the border. */
const TOUCH = 1e-4
/** A line that stays close to a border for less than this, mm, crosses it and does not run along it. */
const CROSSING = 1e-2
/** Halvings that bring a share of a curve down to the last digit. */
const HALVINGS = 52

const distanceTo = ({ inwards, offset }: Border, { x, y }: Point): number => x * inwards.x + y * inwards.y - offset

/** The four borders of a window of the given size, after `matrix` has moved, turned or skewed it. */
export function bordersOf(matrix: Matrix, { width, height }: Size): readonly Border[] {
  const corners = [
    { x: 0, y: 0 },
    { x: width, y: 0 },
    { x: width, y: height },
    { x: 0, y: height },
  ].map((corner) => applyMatrix(matrix, corner))
  const side = matrix[0] * matrix[3] - matrix[1] * matrix[2] < 0 ? -1 : 1
  return corners.map((from, i) => {
    const to = corners[(i + 1) % corners.length]
    const length = Math.hypot(to.x - from.x, to.y - from.y) * side
    const inwards = { x: (from.y - to.y) / length, y: (to.x - from.x) / length }
    return { inwards, offset: from.x * inwards.x + from.y * inwards.y - MARGIN }
  })
}

const mix = (a: Point, b: Point, share: number): Point => ({ x: a.x + (b.x - a.x) * share, y: a.y + (b.y - a.y) * share })

/** Both halves of a segment, divided at a share of its way. */
function divide(from: Point, segment: Segment, share: number): readonly [Segment, Segment] {
  const { to } = segment
  if (segment.kind === 'line') return [{ kind: 'line', to: mix(from, to, share) }, segment]
  const { c1, c2 } = segment
  const [a, b, c] = [mix(from, c1, share), mix(c1, c2, share), mix(c2, to, share)]
  const [d, e] = [mix(a, b, share), mix(b, c, share)]
  return [
    { kind: 'cubic', c1: a, c2: d, to: mix(d, e, share) },
    { kind: 'cubic', c1: e, c2: c, to },
  ]
}

/** Where a cubic polynomial with these Bezier values turns round, as shares between 0 and 1. */
function turnsOf(a: number, b: number, c: number, d: number): readonly number[] {
  // The derivative in the form p t^2 - 2 q t + r, solved so that no digits cancel out.
  const [p, q, r] = [d - 3 * c + 3 * b - a, 2 * b - a - c, b - a]
  const root = Math.sqrt(q * q - p * r)
  const sum = q + (q < 0 ? -root : root)
  return [sum / p, r / sum].filter((share) => share > 0 && share < 1).toSorted((one, other) => one - other)
}

/** The shares of a segment at which it crosses a border. */
function crossingsOf(from: Point, segment: Segment, border: Border): readonly number[] {
  const start = distanceTo(border, from)
  const end = distanceTo(border, segment.to)
  if (segment.kind === 'line') return start >= 0 === end >= 0 ? [] : [start / (start - end)]
  const [b, c] = [distanceTo(border, segment.c1), distanceTo(border, segment.c2)]
  if ([start, b, c, end].every((distance) => distance >= 0) || [start, b, c, end].every((distance) => distance < 0)) return []
  const at = (share: number): number => {
    const rest = 1 - share
    return rest ** 3 * start + 3 * rest * share * (rest * b + share * c) + share ** 3 * end
  }
  const stops = [0, ...turnsOf(start, b, c, end), 1]
  return stops.slice(1).flatMap((to, i) => {
    let [low, high] = [stops[i], to]
    const isInside = at(low) >= 0
    if (isInside === at(high) >= 0) return []
    for (let step = 0; step < HALVINGS; step++) {
      const middle = (low + high) / 2
      if (at(middle) >= 0 === isInside) low = middle
      else high = middle
    }
    return [high]
  })
}

function piecesOf({ start, segments }: SubPath, border: Border): readonly Piece[] {
  const pieces: Piece[] = []
  let from = start
  for (const whole of segments) {
    let isInside = distanceTo(border, from) >= 0
    let rest = whole
    let done = 0
    for (const share of crossingsOf(from, whole, border)) {
      const [before, after] = divide(from, rest, (share - done) / (1 - done))
      pieces.push({ from, segment: before, isInside })
      from = before.to
      rest = after
      done = share
      isInside = !isInside
    }
    pieces.push({ from, segment: rest, isInside })
    from = whole.to
  }
  return pieces
}

const isSame = (one: Point, other: Point): boolean => one.x === other.x && one.y === other.y

/** With the line back to the start written out, as the browser draws it. */
function closedByLine(subPath: SubPath): SubPath {
  const { start, segments, closed } = subPath
  const end = segments.at(-1)?.to
  if (!closed || end === undefined || isSame(end, start)) return subPath
  return { start, segments: [...segments, { kind: 'line', to: start }], closed }
}

const isWithin = (subPath: SubPath, border: Border, depth = 0): boolean =>
  allPoints(subPath).every((point) => distanceTo(border, point) >= depth)

/** Whether a piece gets further in than `depth`. The curve does not get as far as its control points, but at a share of it. */
const isDeeper = ({ from, segment }: Piece, border: Border, depth: number): boolean =>
  allPoints({ start: from, segments: [segment], closed: false }).some((point) => distanceTo(border, point) >= depth)

/**
 * What is left of a line on the inner side of a border: open pieces, or the same line when it was not cut. A piece
 * that runs along the border counts as outside unless it gets as far in as `depth`.
 */
function lineInside(subPath: SubPath, border: Border, depth: number): readonly SubPath[] {
  if (isWithin(subPath, border, depth)) return [subPath]
  const pieces = piecesOf(closedByLine(subPath), border).map((piece) => ({
    ...piece,
    isInside: piece.isInside && isDeeper(piece, border, depth),
  }))
  if (pieces.length > 0 && pieces.every(({ isInside }) => isInside)) return [subPath]
  const isAround = subPath.closed && pieces.length > 1 && pieces[0].isInside && pieces[pieces.length - 1].isInside
  // Going around a closed line starts after a cut, so that the piece over the starting point stays whole.
  const firstCut = isAround ? pieces.findIndex(({ isInside }) => !isInside) : 0
  const runs: { readonly start: Point; readonly segments: Segment[] }[] = []
  let isRunning = false
  for (const { from, segment, isInside } of [...pieces.slice(firstCut), ...pieces.slice(0, firstCut)]) {
    if (isInside && isRunning) runs[runs.length - 1].segments.push(segment)
    else if (isInside) runs.push({ start: from, segments: [segment] })
    isRunning = isInside
  }
  return runs.map((run): SubPath => ({ ...run, closed: false })).filter((run) => extentOf(run) > TOUCH)
}

/** What is left of an area on the inner side of a border. It closes along the border, once for each time it goes around. */
function areaInside(subPath: SubPath, border: Border): readonly SubPath[] {
  if (isWithin(subPath, border)) return [subPath]
  const pieces = piecesOf(closedByLine(subPath), border)
  const inside = pieces.filter(({ isInside }) => isInside)
  if (inside.length === 0) return []
  if (inside.length === pieces.length) return [subPath]
  const segments = inside.flatMap(({ from, segment }, i): readonly Segment[] =>
    i === 0 || isSame(inside[i - 1].segment.to, from) ? [segment] : [{ kind: 'line', to: from }, segment],
  )
  const area: SubPath = { start: inside[0].from, segments, closed: true }
  return allPoints(area).some((point) => distanceTo(border, point) > TOUCH) ? [area] : []
}

type Cut = (subPaths: readonly SubPath[], borders: readonly Border[]) => readonly SubPath[]

const cutWith =
  (cut: (subPath: SubPath, border: Border) => readonly SubPath[]): Cut =>
  (subPaths, borders) =>
    borders.reduce((left, border) => left.flatMap((subPath) => cut(subPath, border)), subPaths)

/** Lines without what sticks out of the borders. What is not cut stays the same object. */
export const cutLines = cutWith((subPath, border) => lineInside(subPath, border, 0))

/** Areas without what sticks out of the borders. Every subpath counts as closed. */
export const cutAreas = cutWith((subPath, border) => areaInside(subPath.closed ? subPath : { ...subPath, closed: true }, border))

/**
 * What a browser shows of the edge of an area that has no stroke. A stroke along the border shows with half its width,
 * but an area that only touches the border from outside, or leaves it open, shows nothing there.
 */
export function cutOutline(areas: readonly SubPath[], rule: FillRule, borders: readonly Border[]): readonly SubPath[] {
  if (areas.every((area) => borders.every((border) => isWithin(area, border)))) return areas
  const lines = cutWith((subPath, border) => lineInside(subPath, border, TOUCH))(areas, borders)
  return [...lines, ...cutEdges(areas, rule, borders, TOUCH, lines)]
}

/** How far along a border a point is. */
const placeAlong = ({ inwards }: Border, { x, y }: Point): number => x * inwards.y - y * inwards.x

/** The stretches along a border that lines inside it draw already, because they run closer to it than `inner` does. */
const drawnAlong = (lines: readonly SubPath[], inner: Border): readonly Span[] =>
  lines.flatMap((line) =>
    piecesOf(closedByLine(line), inner)
      .filter(({ isInside }) => !isInside)
      .map(({ from, segment }): Span => {
        const [one, other] = [placeAlong(inner, from), placeAlong(inner, segment.to)]
        return { from: Math.min(one, other), to: Math.max(one, other) }
      })
      .filter(({ from, to }) => to - from > CROSSING),
  )

/** What is left of a stretch without the others. */
const without = (span: Span, others: readonly Span[]): readonly Span[] =>
  others.reduce<readonly Span[]>(
    (left, { from, to }) =>
      left.flatMap((part) =>
        to <= part.from || from >= part.to
          ? [part]
          : [{ from: part.from, to: from }, { from: to, to: part.to }].filter((rest) => rest.to > rest.from),
      ),
    [span],
  )

/**
 * The stretches of the borders that lie inside an area, where a browser shows its edge cut off sharply. The area has
 * to get as far in as `depth`. What `lines` draw there already is left out.
 */
export function cutEdges(
  areas: readonly SubPath[],
  rule: FillRule,
  borders: readonly Border[],
  depth = 0,
  lines: readonly SubPath[] = [],
): readonly SubPath[] {
  return borders.flatMap((border, i) => {
    const { inwards, offset } = border
    const inner = { inwards, offset: offset + depth }
    const rest = cutAreas(areas, borders.filter((_, other) => other !== i))
    const crossings = rest.flatMap((area): readonly Crossing[] => {
      const pieces = piecesOf(closedByLine(area), inner)
      return pieces.flatMap(({ from, isInside }, place) => {
        const before = pieces.at(place - 1)?.isInside
        if (before === isInside) return []
        return [{ x: placeAlong(border, from), direction: isInside ? 1 : -1 }]
      })
    })
    const pointAt = (x: number): Point => ({ x: x * inwards.y + offset * inwards.x, y: offset * inwards.y - x * inwards.x })
    const drawn = drawnAlong(lines, inner)
    return spansInside(crossings, rule)
      .flatMap((span) => without(span, drawn))
      .filter(({ from, to }) => to - from > TOUCH)
      .map(({ from, to }): SubPath => ({ start: pointAt(from), segments: [{ kind: 'line', to: pointAt(to) }], closed: false }))
  })
}
