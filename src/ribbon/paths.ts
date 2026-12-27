import type { Point, Segment, SubPath } from '../core/types'

/** Builders for the smooth lines the ribbons follow. Units are whatever the caller draws in. */

export interface LoopShape {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
  readonly radius: number
}

/** Control point distance that makes a cubic follow a quarter circle. */
const QUARTER = 0.5522847498

const TINY = 1e-9

const lineTo = (to: Point): Segment => ({ kind: 'line', to })

const towards = (from: Point, to: Point, distance: number): Point => {
  const length = Math.hypot(to.x - from.x, to.y - from.y)
  if (length < TINY) return from
  const share = distance / length
  return { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share }
}

const distanceBetween = (a: Point, b: Point): number => Math.hypot(b.x - a.x, b.y - a.y)

/** The curve from `from` to `to` that leaves and arrives along the two sides meeting at `corner`. */
const cornerCurve = (from: Point, corner: Point, to: Point): Segment => ({
  kind: 'cubic',
  c1: towards(from, corner, distanceBetween(from, corner) * QUARTER),
  c2: towards(to, corner, distanceBetween(to, corner) * QUARTER),
  to,
})

const isStraight = (before: Point, at: Point, after: Point): boolean => {
  const turn = (at.x - before.x) * (after.y - at.y) - (at.y - before.y) * (after.x - at.x)
  return Math.abs(turn) < TINY
}

export function line(from: Point, to: Point): SubPath {
  return { start: from, segments: [lineTo(to)], closed: false }
}

/** How far a corner's curve reaches along each side; never past the middle of a short one. */
const cornerReach = (before: Point, at: Point, after: Point, radius: number): number =>
  Math.min(radius, distanceBetween(before, at) / 2, distanceBetween(at, after) / 2)

const roundCorner = (before: Point, at: Point, after: Point, radius: number): readonly Segment[] => {
  const reach = cornerReach(before, at, after, radius)
  if (reach < TINY || isStraight(before, at, after)) return [lineTo(at)]
  const from = towards(at, before, reach)
  return [lineTo(from), cornerCurve(from, at, towards(at, after, reach))]
}

/** An open line through the points, with every corner rounded. */
export function roundedPath(points: readonly Point[], radius: number): SubPath {
  const [start, ...rest] = points
  if (!start) throw new Error('A path needs at least one point')
  const segments = rest.flatMap((at, i): readonly Segment[] => {
    const before = points[i] ?? start
    const after = points[i + 2]
    return after ? roundCorner(before, at, after, radius) : [lineTo(at)]
  })
  return { start, segments, closed: false }
}

/** A closed line through the points, with every corner rounded. */
export function roundedPolygon(points: readonly Point[], radius: number): SubPath {
  const first = points[0]
  const last = points.at(-1)
  if (!first || !last || points.length < 3) throw new Error('A closed path needs at least three points')
  const corners = points.flatMap((at, i) => roundCorner(points[i - 1] ?? last, at, points[i + 1] ?? first, radius))
  const start = { x: (first.x + last.x) / 2, y: (first.y + last.y) / 2 }
  return { start, segments: [...corners, lineTo(start)], closed: true }
}

export function roundedLoop({ x, y, width, height, radius }: LoopShape): SubPath {
  const right = x + width
  const bottom = y + height
  return roundedPolygon([{ x, y }, { x: right, y }, { x: right, y: bottom }, { x, y: bottom }], radius)
}

export function circle(center: Point, radius: number): SubPath {
  return roundedLoop({ x: center.x - radius, y: center.y - radius, width: radius * 2, height: radius * 2, radius })
}

/** Scales a path about the origin, then moves it. */
export function scalePath({ start, segments, closed }: SubPath, scale: number, offset: Point): SubPath {
  const map = ({ x, y }: Point): Point => ({ x: x * scale + offset.x, y: y * scale + offset.y })
  return {
    start: map(start),
    segments: segments.map((segment) =>
      segment.kind === 'line'
        ? { kind: 'line', to: map(segment.to) }
        : { kind: 'cubic', c1: map(segment.c1), c2: map(segment.c2), to: map(segment.to) },
    ),
    closed,
  }
}

const round = (value: number): string => String(Math.round(value * 100) / 100 + 0)

export function toPathData(paths: readonly SubPath[]): string {
  const at = ({ x, y }: Point): string => `${round(x)} ${round(y)}`
  return paths
    .map(({ start, segments, closed }) => {
      const body = segments.map((segment) =>
        segment.kind === 'line' ? `L${at(segment.to)}` : `C${at(segment.c1)} ${at(segment.c2)} ${at(segment.to)}`,
      )
      return `M${at(start)}${body.join('')}${closed ? 'Z' : ''}`
    })
    .join('')
}
