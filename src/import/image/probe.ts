import type { Point } from '../../core/types'
import type { MeasuredInk } from './distance'
import type { InkField } from './ink'
import { distanceBetween } from './straight'

/** One point of a centre line, in pixels, with how far it can be believed. */
export interface Sample extends Point {
  /** 1 when both edges of the line were found beside it, close to 0 when it is only a pixel's position. */
  readonly weight: number
  /** Distance to the nearest paper: about half the width of the line. */
  readonly reach: number
}

/** Enough to keep a stretch without a measurement in shape, not enough to pull on a measured one. */
export const GUESS_WEIGHT = 0.01
/** Length in pixels of the steps in which an edge, or a place inside it, is looked for. */
const STEP = 0.5
/** The two edges belong to one line when they are hardly further apart than the nearest paper suggests. */
const MAX_EXTRA_WIDTH = 1.15
/** The distance to the nearest paper is counted between pixel centres, which can be off by this much. */
const PIXEL_ERROR = 0.5
/** The thinned line runs at most this far beside the middle, plus a share of the half-width. */
const MAX_SHIFT = 1
const MAX_SHIFT_SHARE = 0.25
const MIN_CHORD = 2
/** The direction in which a line ends is taken over this many points and one half-width more. */
const END_POINTS = 3
/** The end of the ink is at most this many half-widths ahead of the end of the thinned line. */
const MAX_END = 3
/** Share of the line's half-width that must be ink on all sides of a corner or junction. */
const MIN_COVER = 0.65

/** The half-width most of the line has, whatever happens at its ends. */
export function typicalReach(samples: readonly Sample[]): number {
  const reaches = Float64Array.from(samples, ({ reach }) => reach).toSorted()
  return reaches[Math.floor(reaches.length / 2)]
}

/** Middle of a cell in pixel units. The margin of the field makes column 1 the picture's column 0. */
export const cellCenter = (cell: number, stride: number): Point => ({
  x: (cell % stride) - 0.5,
  y: Math.floor(cell / stride) - 0.5,
})

/**
 * Moves the cells of a thinned line to the true middle of the ink. The grey of a pixel on the edge tells
 * how much of it is covered, so the two edges can be located to a fraction of a pixel.
 */
export function centerSamples(cells: readonly number[], isClosed: boolean, ink: MeasuredInk): readonly Sample[] {
  const last = cells.length - 1
  const cellNear = (i: number): number =>
    cells[isClosed ? (i + cells.length) % cells.length : Math.min(last, Math.max(0, i))]
  return cells.map((cell, i) => {
    const center = cellCenter(cell, ink.stride)
    const reach = ink.reach[cell]
    const chord = Math.min(last, Math.max(MIN_CHORD, Math.round(reach)))
    const across = normalOf(cellCenter(cellNear(i - chord), ink.stride), cellCenter(cellNear(i + chord), ink.stride))
    const limit = 2 * reach + MIN_CHORD
    const left = distanceToEdge(ink, center, across, limit)
    const right = distanceToEdge(ink, center, { x: -across.x, y: -across.y }, limit)
    const shift = (left - right) / 2
    const isClear = isOneLine((left + right) / 2, reach) && Math.abs(shift) <= MAX_SHIFT + reach * MAX_SHIFT_SHARE
    if (!isClear) return { ...center, weight: GUESS_WEIGHT, reach }
    return { x: center.x + across.x * shift, y: center.y + across.y * shift, weight: 1, reach }
  })
}

/** Whether ink so wide around a point with its nearest paper at `reach` is a single line, with no other beside it. */
const isOneLine = (halfWidth: number, reach: number): boolean => halfWidth <= reach * MAX_EXTRA_WIDTH + PIXEL_ERROR

/** How far the ink goes from a point in a direction of length 1. Infinite when it goes beyond `limit`. */
export function distanceToEdge(field: InkField, from: Point, direction: Point, limit: number): number {
  let before = inkAt(field, from.x, from.y)
  for (let far = STEP; far <= limit + STEP; far += STEP) {
    const here = inkAt(field, from.x + direction.x * far, from.y + direction.y * far)
    if (here <= 0) return far - (STEP * here) / (here - Math.max(before, 0) || -1)
    before = here
  }
  return Infinity
}

/** Whether the straight way from a point on the ink to another point never leaves the ink. */
export function isInkBetween(from: Point, to: Point, ink: InkField): boolean {
  const length = distanceBetween(from, to)
  if (length === 0) return true
  const direction = { x: (to.x - from.x) / length, y: (to.y - from.y) / length }
  return distanceToEdge(ink, from, direction, length - STEP) === Infinity
}

/** The field between pixel centres, blended from the four around. */
function inkAt({ stride, rows, values }: InkField, x: number, y: number): number {
  const column = Math.min(stride - 2, Math.max(0, Math.floor(x + 0.5)))
  const row = Math.min(rows - 2, Math.max(0, Math.floor(y + 0.5)))
  const right = x + 0.5 - column
  const down = y + 0.5 - row
  const cell = row * stride + column
  const above = values[cell] * (1 - right) + values[cell + 1] * right
  const below = values[cell + stride] * (1 - right) + values[cell + stride + 1] * right
  return above * (1 - down) + below * down
}

export interface PenStop {
  readonly point: Point
  /** How far beyond the last point of the line it lies. Below zero when the line goes too far. */
  readonly ahead: number
}

/**
 * Where the round pen that drew a line stopped: half a line width before the ink ends. The width is measured
 * beside the line a little way back. `reach`, the distance from the last point to the nearest paper, stands in
 * for it on a stub so short that there is other ink beside it there.
 */
export function penStop(line: readonly Point[], reach: number, ink: MeasuredInk, halfWidth?: number): PenStop {
  const end = line[line.length - 1]
  const back = line[Math.max(0, line.length - 1 - END_POINTS - Math.round(reach))]
  const length = distanceBetween(end, back)
  if (length === 0) return { point: end, ahead: 0 }

  const forwards = { x: (end.x - back.x) / length, y: (end.y - back.y) / length }
  const limit = MAX_END * reach
  const ahead = distanceToEdge(ink, end, forwards, limit) - (halfWidth ?? halfWidthAt(ink, back, forwards, limit) ?? reach)
  if (!Number.isFinite(ahead)) return { point: end, ahead: 0 }
  return { point: { x: end.x + forwards.x * ahead, y: end.y + forwards.y * ahead }, ahead }
}

/** Null where there is other ink beside the line. */
function halfWidthAt(ink: MeasuredInk, point: Point, { x, y }: Point, limit: number): number | null {
  const [left, right] = [distanceToEdge(ink, point, { x: -y, y: x }, limit), distanceToEdge(ink, point, { x: y, y: -x }, limit)]
  const halfWidth = (left + right) / 2
  return isOneLine(halfWidth, reachAt(ink, point)) ? halfWidth : null
}

/**
 * Lines can aim at a point beyond the ink, as at a corner that was cut off flat. Moves such a point towards
 * `home`, which lies inside, until enough ink surrounds it for lines of half-width `reach`.
 */
export function keepOnInk(point: Point, home: Point, reach: number, ink: MeasuredInk): Point {
  const needed = MIN_COVER * reach
  const steps = Math.ceil(distanceBetween(point, home) / STEP)
  for (let step = 0; step < steps; step++) {
    const share = step / steps
    const moved = { x: point.x + (home.x - point.x) * share, y: point.y + (home.y - point.y) * share }
    if (reachAt(ink, moved) >= needed && isInkBetween(home, moved, ink)) return moved
  }
  return home
}

function reachAt({ stride, rows, reach }: MeasuredInk, { x, y }: Point): number {
  const column = Math.min(stride - 1, Math.max(0, Math.floor(x) + 1))
  const row = Math.min(rows - 1, Math.max(0, Math.floor(y) + 1))
  return reach[row * stride + column]
}

function normalOf(from: Point, to: Point): Point {
  const x = to.x - from.x
  const y = to.y - from.y
  const length = Math.hypot(x, y)
  return length === 0 ? { x: 1, y: 0 } : { x: -y / length, y: x / length }
}
