import type { Point, Segment, SubPath } from '../../core/types'
import type { Page } from './page'

/** Backgrounds are often a hair too small or half a pixel off. This share of the page may stay bare on each side. */
const SLACK = 0.01

/** Straight pieces per curve. They follow any curve far more closely than the slack. */
const PIECES_PER_CURVE = 16

interface Edge {
  readonly from: Point
  readonly to: Point
}

/** Which side of an edge a point is on: positive on the one, negative on the other. */
const sideOf = ({ from, to }: Edge, point: Point): number =>
  (to.x - from.x) * (point.y - from.y) - (to.y - from.y) * (point.x - from.x)

function pointOnCubic(from: Point, { c1, c2, to }: Segment & { kind: 'cubic' }, share: number): Point {
  const rest = 1 - share
  const mix = (a: number, b: number, c: number, d: number): number =>
    rest ** 3 * a + 3 * rest ** 2 * share * b + 3 * rest * share ** 2 * c + share ** 3 * d
  return { x: mix(from.x, c1.x, c2.x, to.x), y: mix(from.y, c1.y, c2.y, to.y) }
}

/** The edges of an area, with curves cut into straight pieces. */
function edgesOf({ start, segments }: SubPath): readonly Edge[] {
  const points = segments.flatMap((segment, index) => {
    if (segment.kind === 'line') return [segment.to]
    const from = index === 0 ? start : segments[index - 1].to
    return Array.from({ length: PIECES_PER_CURVE }, (_, piece) =>
      pointOnCubic(from, segment, (piece + 1) / PIECES_PER_CURVE),
    )
  })
  const corners = [start, ...points]
  return corners.map((from, index) => ({ from, to: corners[(index + 1) % corners.length] }))
}

/** Whether an edge stays out of a four-sided area: there is then a line with one of them on either side. */
function staysOutOf(corners: readonly Point[], center: Point, edge: Edge): boolean {
  const sides = corners.map((from, index) => ({ from, to: corners[(index + 1) % corners.length] }))
  const isBeyond = (side: Edge): boolean =>
    [edge.from, edge.to].every((end) => sideOf(side, end) * sideOf(side, center) <= 0)
  const ofCorners = corners.map((corner) => sideOf(edge, corner))
  return sides.some(isBeyond) || ofCorners.every((side) => side >= 0) || ofCorners.every((side) => side <= 0)
}

/** How many times the edges go around a point, less the times they go around it the other way. */
const turnsAround = (point: Point, edges: readonly Edge[]): number =>
  edges.reduce((turns, edge) => {
    const [isFromAbove, isToAbove] = [edge.from.y <= point.y, edge.to.y <= point.y]
    if (isFromAbove && !isToAbove && sideOf(edge, point) > 0) return turns + 1
    if (!isFromAbove && isToAbove && sideOf(edge, point) < 0) return turns - 1
    return turns
  }, 0)

/** Whether a filled shape hides the whole page: no edge crosses the page, and its middle is inside. */
export function coversPage(subPaths: readonly SubPath[], rule: string, { corners }: Page): boolean {
  const center = { x: (corners[0].x + corners[2].x) / 2, y: (corners[0].y + corners[2].y) / 2 }
  const inner = corners.map(({ x, y }) => ({
    x: x + (center.x - x) * 2 * SLACK,
    y: y + (center.y - y) * 2 * SLACK,
  }))
  const edges = subPaths.flatMap(edgesOf)
  if (!edges.every((edge) => staysOutOf(inner, center, edge))) return false
  const turns = turnsAround(center, edges)
  return rule === 'evenodd' ? turns % 2 !== 0 : turns !== 0
}
