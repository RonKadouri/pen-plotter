import type { Bounds, FillRule, Point, SubPath } from '../../core/types'
import type { Edge } from '../../geometry/boundary'
import { flattenCubic } from '../../geometry/curves'
import { createOverlapFinder } from '../../geometry/overlap'
import { between, boundsOf, distanceToSegment } from '../../geometry/points'
import type { Region } from '../../geometry/region'
import { createRegion } from '../../geometry/region'
import { withoutSpans } from '../../geometry/spans'
import type { Span } from '../../geometry/spans'
import { allPoints } from './outline'

/** One painted element, as far as it matters to what lies on top of it. */
export interface Layer {
  readonly fill: {
    readonly areas: readonly SubPath[]
    readonly rule: FillRule
    readonly isDark: boolean
    /** Whether it hides what is below. */
    readonly isCover: boolean
  } | null
  /** `reach` is half the width, in millimetres. */
  readonly stroke: { readonly lines: readonly SubPath[]; readonly isDark: boolean; readonly reach: number } | null
}

/** Answers questions about elements by their place in the drawing order. */
export interface Layers {
  /** Whether the filled area of an element lies over anything dark that can still be seen. */
  readonly isOverInk: (place: number) => boolean
  /** Whether the stroke of an element runs through a dark area that can still be seen. */
  readonly crossesInk: (place: number) => boolean
}

/** Curves may be this share of the size of their element off, as straight pieces. */
const FLATNESS = 0.001
/** Two areas that share an edge overlap a little through rounding. Up to this share of an area that does not count. */
const SLIVER = 0.002
/** For a thin area a share of its own thickness counts instead. */
const THIN_SLIVER = 0.02
/** Rows to look for an overlap in, spread evenly. One more goes through the middle of each dark area. */
const EVEN_ROWS = 48
/** And edges to look on both sides of, for small overlaps between those. Shared out among the areas, at most so many each. */
const EDGES = 48
const EDGES_EACH = 16
/** Among more areas than this nobody misses the outline of an overlap that no row found. */
const MOST_AREAS = 24
/** An edge is short up to this share of the size of the element. A longer one is looked at in this many places. */
const SHORT_PIECE = 0.2
const PLACES = 3
/** A wide line reaches this much further at a square corner than at its sides. */
const CORNER = Math.SQRT2
/** Points to look at on each straight piece of a line. */
const SAMPLES = 8

const longerSide = ({ minX, minY, maxX, maxY }: Bounds): number => Math.max(maxX - minX, maxY - minY)

const shorterSide = ({ minX, minY, maxX, maxY }: Bounds): number => Math.min(maxX - minX, maxY - minY)

const grown = ({ minX, minY, maxX, maxY }: Bounds, by: number): Bounds => ({
  minX: minX - by,
  minY: minY - by,
  maxX: maxX + by,
  maxY: maxY + by,
})

function flatten({ start, segments, closed }: SubPath, tolerance: number): readonly Point[] {
  const points = [start]
  for (const segment of segments) {
    const from = points[points.length - 1]
    if (segment.kind === 'line') points.push(segment.to)
    else points.push(...flattenCubic({ ...segment, from }, tolerance))
  }
  return closed ? [...points, start] : points
}

function flattenAll(subPaths: readonly SubPath[]): readonly (readonly Point[])[] {
  const box = boundsOf(subPaths.flatMap(allPoints))
  const tolerance = box ? longerSide(box) * FLATNESS : 0
  return tolerance > 0 ? subPaths.map((subPath) => flatten(subPath, tolerance)) : subPaths.map(({ start }) => [start])
}

const edgesOf = (lines: readonly (readonly Point[])[]): readonly Edge[] =>
  lines.flatMap((points) => (points.length === 1 ? [{ a: points[0], b: points[0] }] : points.slice(1).map((b, i) => ({ a: points[i], b }))))

/** Remembers what was worked out for each place. Most elements are never asked about. */
function remember<T>(work: (place: number) => T): (place: number) => T {
  const known = new Map<number, T>()
  return (place) => {
    const found = known.get(place)
    if (found !== undefined || known.has(place)) return found as T
    const value = work(place)
    known.set(place, value)
    return value
  }
}

const shared = (one: readonly Span[], other: readonly Span[]): readonly Span[] =>
  one.flatMap(({ from, to }) =>
    other.map((span) => ({ from: Math.max(from, span.from), to: Math.min(to, span.to) })).filter((span) => span.to > span.from),
  )

/** An area below another one, and whether it is dark or a white one that hides. */
interface Below {
  readonly area: Region
  readonly isDark: boolean
}

/** Whether anything dark can be seen through `top` along the row at height `y`. `below` starts with the nearest. */
function isInkAt(y: number, top: Region, below: readonly Below[], sliver: number): boolean {
  let left = top.spansAt(y)
  if (left.length === 0) return false
  const narrowest = Math.min(sliver, THIN_SLIVER * Math.max(...left.map(({ from, to }) => to - from)))
  for (const { area, isDark } of below) {
    if (y < area.box.minY || y > area.box.maxY) continue
    const spans = area.spansAt(y, left[0].from, left[left.length - 1].to)
    if (isDark && shared(left, spans).some(({ from, to }) => to - from > narrowest)) return true
    if (!isDark) left = withoutSpans(left, spans, 0)
    if (left.length === 0) return false
  }
  return false
}

const isAround = (outer: Bounds, { minX, minY, maxX, maxY }: Bounds): boolean =>
  outer.minX <= minX && outer.minY <= minY && outer.maxX >= maxX && outer.maxY >= maxY

const boxAround = ({ a, b }: Edge, reach: number): Bounds => ({
  minX: Math.min(a.x, b.x) - reach,
  minY: Math.min(a.y, b.y) - reach,
  maxX: Math.max(a.x, b.x) + reach,
  maxY: Math.max(a.y, b.y) + reach,
})

/** The part of a straight piece that lies in a box, or null. */
function withinBox({ a, b }: Edge, { minX, minY, maxX, maxY }: Bounds): Edge | null {
  let [from, to] = [0, 1]
  const limits = [
    [a.x, b.x - a.x, minX, maxX],
    [a.y, b.y - a.y, minY, maxY],
  ]
  for (const [start, way, least, most] of limits) {
    if (way === 0 && (start < least || start > most)) return null
    if (way === 0) continue
    const ends = [(least - start) / way, (most - start) / way]
    from = Math.max(from, Math.min(...ends))
    to = Math.min(to, Math.max(...ends))
  }
  return from < to ? { a: between(a, b, from), b: between(a, b, to) } : null
}

/** How far along `edge`, from 0 to 1, it meets another one. Null when it does not. */
function meetingOf({ a, b }: Edge, other: Edge): number | null {
  const one = (other.b.x - other.a.x) * (a.y - other.a.y) - (other.b.y - other.a.y) * (a.x - other.a.x)
  const two = (other.b.x - other.a.x) * (b.y - other.a.y) - (other.b.y - other.a.y) * (b.x - other.a.x)
  if (one > 0 === two > 0) return null
  return one / (one - two)
}

/** The stretches of an edge that lie inside an area. */
function partsWithin(edge: Edge, area: Region): readonly Edge[] {
  const inBox = withinBox(edge, area.box)
  if (inBox === null) return []
  const { a, b } = inBox
  const sides = area.edgesIn(boxAround(inBox, 0))
  // Meeting the straight line through a side elsewhere only adds a stop that does no harm.
  const stops = [0, ...sides.flatMap((side) => meetingOf(inBox, side) ?? []), 1].toSorted((one, other) => one - other)
  return stops
    .slice(1)
    .map((to, i) => ({ a: between(a, b, stops[i]), b: between(a, b, to) }))
    .filter((part) => area.contains(between(part.a, part.b, 0.5)))
}

const partsOf = ({ a, b }: Edge): readonly Edge[] =>
  Array.from({ length: PLACES }, (_, i) => ({ a: between(a, b, i / PLACES), b: between(a, b, (i + 1) / PLACES) }))

const lengthOf = ({ a, b }: Edge): number => Math.hypot(b.x - a.x, b.y - a.y)

/**
 * Points beside the longest edges of an area, on both sides and this far off. The edges of an area below end where
 * `top` does. A piece of a curve is short, so its middle will do.
 */
function pointsBeside(area: Region, top: Region, count: number, away: number): readonly Point[] {
  const short = SHORT_PIECE * longerSide(top.box)
  return area
    .edgesIn(top.box)
    .flatMap((edge) => withinBox(edge, top.box) ?? [])
    .map((edge) => ({ edge, length: lengthOf(edge) }))
    .toSorted((one, other) => other.length - one.length)
    .slice(0, count)
    .flatMap(({ edge, length }) => (length <= short ? [edge] : (area === top ? [edge] : partsWithin(edge, top)).flatMap(partsOf)))
    .flatMap((edge) => {
      const { a, b } = edge
      const [x, y] = [((a.y - b.y) / lengthOf(edge)) * away, ((b.x - a.x) / lengthOf(edge)) * away]
      const at = between(a, b, 0.5)
      return [{ x: at.x + x, y: at.y + y }, { x: at.x - x, y: at.y - y }]
    })
}

/** Whether an area leaves nothing of a box bare: no edge comes near the box, and its middle is inside. */
function isAllOver(area: Region | null, box: Bounds): boolean {
  if (area === null || !isAround(area.box, box) || !area.contains({ x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 })) return false
  return area.edgesIn(box).length === 0
}

const commonBox = (one: Bounds, other: Bounds): Bounds => ({
  minX: Math.max(one.minX, other.minX),
  minY: Math.max(one.minY, other.minY),
  maxX: Math.min(one.maxX, other.maxX),
  maxY: Math.min(one.maxY, other.maxY),
})

/** Without the areas that one white area hides all of, as far as they lie below `top`. */
function withoutHidden(below: readonly Below[], top: Bounds): readonly Below[] {
  const covers: Region[] = []
  return below.filter(({ area, isDark }) => {
    const part = commonBox(area.box, top)
    if (covers.some((cover) => isAllOver(cover, part))) return false
    if (!isDark) covers.push(area)
    return true
  })
}

/** Whether `top` lies over a dark area that none of the white ones between them hides. `all` starts with the nearest. */
function isOver(top: Region, all: readonly Below[]): boolean {
  const { minX, minY, maxX, maxY } = top.box
  const sliver = SLIVER * longerSide(top.box)
  const thin = Math.min(sliver, THIN_SLIVER * shorterSide(top.box))
  const isMoreThanTouched = ({ box }: Region): boolean =>
    Math.min(maxX, box.maxX) - Math.max(minX, box.minX) > thin && Math.min(maxY, box.maxY) - Math.max(minY, box.minY) > thin
  const dark = all.flatMap(({ area, isDark }) => (isDark && isMoreThanTouched(area) ? [commonBox(area.box, top.box)] : []))
  if (dark.length === 0) return false
  const isSeen = (y: number): boolean => isInkAt(y, top, all, sliver)
  const evenRows = Array.from({ length: EVEN_ROWS }, (_, i) => minY + ((i + 0.5) / EVEN_ROWS) * (maxY - minY))
  if (evenRows.some(isSeen) || dark.some((box) => isSeen((box.minY + box.maxY) / 2))) return true
  const below = withoutHidden(all, top.box)
  if (below.length > MOST_AREAS) return false
  // What the rows miss is small. Its sides are edges of the areas around it, whichever way it lies.
  const isDarkPoint = (point: Point): boolean => top.contains(point) && (below.find(({ area }) => area.contains(point))?.isDark ?? false)
  const areas = [top, ...below.map(({ area }) => area)]
  const count = Math.min(EDGES_EACH, Math.ceil(EDGES / areas.length))
  return areas.some((area) => pointsBeside(area, top, count, thin / 2).some((point) => isDarkPoint(point) && isSeen(point.y)))
}

const sideOf = (a: Point, b: Point, p: Point): number => Math.sign((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x))

const isCrossing = (one: Edge, other: Edge): boolean =>
  sideOf(one.a, one.b, other.a) * sideOf(one.a, one.b, other.b) < 0 && sideOf(other.a, other.b, one.a) * sideOf(other.a, other.b, one.b) < 0

/** Whether the ink of a line, as wide as it is, gets onto an area. */
function isTouched(area: Region, line: readonly Edge[], reach: number): boolean {
  const { minX, minY, maxX, maxY } = grown(area.box, reach)
  const near = line.filter(
    ({ a, b }) => Math.max(a.x, b.x) >= minX && Math.min(a.x, b.x) <= maxX && Math.max(a.y, b.y) >= minY && Math.min(a.y, b.y) <= maxY,
  )
  return near.some((edge) => {
    const { a, b } = edge
    // Two straight pieces are nearest at an end of one of them, unless they cross.
    const isNear = (side: Edge): boolean =>
      isCrossing(edge, side) ||
      [a, b].some((end) => distanceToSegment(end, side.a, side.b) <= reach) ||
      [side.a, side.b].some((end) => distanceToSegment(end, a, b) <= reach)
    return area.contains(a) || area.contains(b) || area.edgesIn(boxAround(edge, reach)).some(isNear)
  })
}

/** Whether a line runs through an area, and not just along its edge. */
function runsThrough(line: readonly Edge[], area: Region, covers: readonly Region[]): boolean {
  const margin = SLIVER * longerSide(area.box)
  return line.some((edge) => {
    const part = withinBox(edge, area.box)
    if (part === null) return false
    const sides = area.edgesIn(boxAround(part, margin))
    // Without an edge near it all of the piece is inside, or none of it.
    if (sides.length === 0 && !area.contains(part.a)) return false
    return Array.from({ length: SAMPLES }, (_, i) => between(part.a, part.b, (i + 0.5) / SAMPLES)).some(
      (point) =>
        (sides.length === 0 || area.contains(point)) &&
        sides.every(({ a, b }) => distanceToSegment(point, a, b) > margin) &&
        !covers.some((cover) => cover.contains(point)),
    )
  })
}

function boxOfLayer({ fill, stroke }: Layer): Bounds | null {
  const box = boundsOf([...(fill?.areas ?? []), ...(stroke?.lines ?? [])].flatMap(allPoints))
  return box && grown(box, (stroke?.reach ?? 0) * CORNER)
}

export function createLayers(layers: readonly Layer[]): Layers {
  const boxesWhere = (isWanted: (layer: Layer) => boolean): readonly (Bounds | null)[] =>
    layers.map((layer) => (isWanted(layer) ? boxOfLayer(layer) : null))
  // Apart, because in most drawings there are few of one kind and many of the other.
  const darkOver = createOverlapFinder(boxesWhere(({ fill, stroke }) => fill?.isDark || stroke?.isDark || false))
  const coversOver = createOverlapFinder(boxesWhere(({ fill }) => fill !== null && fill.isCover && !fill.isDark))
  const regionOf = remember((place) => {
    const { fill } = layers[place]
    return fill && createRegion(flattenAll(fill.areas), fill.rule)
  })
  const linesOf = remember((place) => edgesOf(flattenAll(layers[place].stroke?.lines ?? [])))

  /** The places that matter below an element, from the nearest down: nothing under a white area that covers all of it. */
  const placesBelow = (place: number): readonly number[] => {
    const box = boxOfLayer(layers[place])
    const dark = box ? darkOver(box).filter((other) => other < place) : []
    if (box === null || dark.length === 0) return []
    const covers = coversOver(box).filter((other) => other < place && other > dark[0])
    const floor = covers.findLast((cover) => isAllOver(regionOf(cover), box)) ?? -1
    return [...dark, ...covers].filter((other) => other > floor).toSorted((a, b) => b - a)
  }
  const areasAt = (places: readonly number[]): readonly Below[] =>
    places.flatMap((place) => {
      const [area, isDark] = [regionOf(place), layers[place].fill?.isDark ?? false]
      return area ? [{ area, isDark }] : []
    })

  return {
    isOverInk: (place) => {
      const places = placesBelow(place)
      const own = places.length > 0 ? regionOf(place) : null
      if (own === null) return false
      const isOnLine = (other: number): boolean => {
        const { stroke } = layers[other]
        const reach = (stroke?.reach ?? 0) * CORNER + (layers[place].stroke?.reach ?? 0)
        return stroke !== null && stroke.isDark && isTouched(own, linesOf(other), reach)
      }
      return isOver(own, areasAt(places)) || places.some(isOnLine)
    },
    crossesInk: (place) => {
      const below = areasAt(placesBelow(place))
      return below.some(({ area, isDark }, i) => {
        const covers = below.slice(0, i).flatMap((other) => (other.isDark ? [] : [other.area]))
        return isDark && runsThrough(linesOf(place), area, covers)
      })
    },
  }
}
