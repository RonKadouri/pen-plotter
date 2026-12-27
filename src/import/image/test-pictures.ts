import type { GrayImage, Point, Shape } from '../../core/types'
import type { MeasuredInk } from './distance'
import { edgeDistance } from './distance'
import { MM_PER_PIXEL } from './gray'
import { cleanInk, inkField } from './ink'
import type { Sample } from './probe'

/**
 * Pictures painted from lines whose true position is known, and the tools to measure how far
 * a trace strays from them. Used by the tests only. Everything here is in pixels.
 */
export interface PaintedLine {
  readonly points: readonly Point[]
  /** Half the width of the line. The pen is round, so ends and corners are too. */
  readonly radius: number
  readonly closed?: boolean
}

const WHITE = 255

export const at = (x: number, y: number): Point => ({ x, y })

export const blankPage = (width: number, height: number, value: number = WHITE): GrayImage => ({
  width,
  height,
  data: new Uint8Array(width * height).fill(value),
})

/** Repeatable noise between -1 and 1: the same seed always gives the same picture. */
export function noiseSource(seed: number): () => number {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 31 - 1
  }
}

/** Changes every pixel; `change` gets the old value and the pixel's column and row. */
export function repaint(page: GrayImage, change: (value: number, x: number, y: number) => number): GrayImage {
  const data = new Uint8ClampedArray(page.data.length)
  for (let i = 0; i < data.length; i++) {
    data[i] = change(page.data[i], i % page.width, Math.floor(i / page.width))
  }
  return { ...page, data: new Uint8Array(data.buffer) }
}

export const negative = (page: GrayImage): GrayImage => repaint(page, (value) => WHITE - value)

export const addGrain = (page: GrayImage, strength: number, seed: number): GrayImage => {
  const noise = noiseSource(seed)
  return repaint(page, (value) => value + strength * noise())
}

/** Draws anti-aliased lines with a round pen. A line with one point is a round blob. */
export function drawLines(page: GrayImage, lines: readonly PaintedLine[], ink: number = 0): GrayImage {
  const coverage = new Float32Array(page.data.length)
  for (const line of lines) {
    for (const [from, to] of segmentsOf(line)) coverSegment(coverage, page, from, to, line.radius)
  }
  return repaint(page, (value, x, y) => {
    const covered = coverage[y * page.width + x]
    return value * (1 - covered) + ink * covered
  })
}

/** Painted lines the way the tracing sees them, on a square page of `size` pixels. */
export function inkOf(lines: readonly PaintedLine[], size: number = 100, grain: number = 0): MeasuredInk {
  const page = addGrain(drawLines(blankPage(size, size), lines), grain, 9)
  const field = cleanInk(inkField(page, { threshold: 128, invert: false, minSize: 0 }), 0)
  return { ...field, reach: edgeDistance(field) }
}

/** Samples about one pixel apart, as measured along a clean line of half-width `reach`. */
export function samplesAlong(path: readonly Point[], reach: number): readonly Sample[] {
  const samples = path.slice(1).flatMap((to, i) => {
    const from = path[i]
    const steps = Math.max(1, Math.round(distance(from, to)))
    return Array.from({ length: steps }, (_, step) => {
      const share = step / steps
      return { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share, weight: 1, reach }
    })
  })
  return [...samples, { ...path[path.length - 1], weight: 1, reach }]
}

export const circle = (center: Point, radius: number, steps: number = 180): readonly Point[] =>
  Array.from({ length: steps }, (_, i) => {
    const angle = (2 * Math.PI * i) / steps
    return at(center.x + radius * Math.cos(angle), center.y + radius * Math.sin(angle))
  })

/** The lines of a trace, one per subpath, back in pixels. A closed one returns to its start. */
export const tracedLines = (shapes: readonly Shape[]): readonly (readonly Point[])[] =>
  shapes.flatMap(({ subPaths }) =>
    subPaths.map(({ start, segments, closed }) => {
      const points = [start, ...segments.map(({ to }) => to), ...(closed ? [start] : [])]
      return points.map(({ x, y }) => at(x / MM_PER_PIXEL, y / MM_PER_PIXEL))
    }),
  )

export const paintedPaths = (lines: readonly PaintedLine[]): readonly (readonly Point[])[] =>
  lines.map((line) => segmentsOf(line).reduce<Point[]>((path, [, to]) => [...path, to], [line.points[0]]))

/** The farthest any part of `from` gets from the nearest part of `to`. */
export function largestGap(from: readonly (readonly Point[])[], to: readonly (readonly Point[])[]): number {
  const gaps = from.flatMap((path) => alongPath(path).map((point) => distanceToPaths(point, to)))
  return Math.max(0, ...gaps)
}

export const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y)

const SAMPLE_GAP = 0.25

/** Points a quarter of a pixel apart all along a path. */
export function alongPath(path: readonly Point[]): readonly Point[] {
  const samples = path.slice(1).flatMap((to, i) => {
    const from = path[i]
    const steps = Math.max(1, Math.ceil(distance(from, to) / SAMPLE_GAP))
    return Array.from({ length: steps }, (_, step) => {
      const share = (step + 1) / steps
      return at(from.x + (to.x - from.x) * share, from.y + (to.y - from.y) * share)
    })
  })
  return [path[0], ...samples]
}

export function distanceToPaths(point: Point, paths: readonly (readonly Point[])[]): number {
  let nearest = Infinity
  for (const path of paths) {
    for (let i = 0; i < path.length; i++) {
      nearest = Math.min(nearest, distanceToSegment(point, path[Math.max(0, i - 1)], path[i]))
    }
  }
  return nearest
}

function distanceToSegment(point: Point, from: Point, to: Point): number {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const lengthSquared = dx * dx + dy * dy
  const along = lengthSquared === 0 ? 0 : ((point.x - from.x) * dx + (point.y - from.y) * dy) / lengthSquared
  const share = Math.min(1, Math.max(0, along))
  return Math.hypot(point.x - from.x - dx * share, point.y - from.y - dy * share)
}

function segmentsOf({ points, closed }: PaintedLine): readonly (readonly [Point, Point])[] {
  if (points.length === 1) return [[points[0], points[0]]]
  const open = points.slice(1).map((to, i) => [points[i], to] as const)
  return closed ? [...open, [points[points.length - 1], points[0]]] : open
}

const clampToOne = (value: number): number => Math.min(1, Math.max(0, value))

function coverSegment(coverage: Float32Array, page: GrayImage, from: Point, to: Point, radius: number): void {
  const reach = radius + 1
  const left = Math.max(0, Math.floor(Math.min(from.x, to.x) - reach))
  const right = Math.min(page.width - 1, Math.ceil(Math.max(from.x, to.x) + reach))
  const top = Math.max(0, Math.floor(Math.min(from.y, to.y) - reach))
  const bottom = Math.min(page.height - 1, Math.ceil(Math.max(from.y, to.y) + reach))
  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      const away = distanceToSegment(at(x + 0.5, y + 0.5), from, to)
      const covered = clampToOne(away + radius + 0.5) - clampToOne(away - radius + 0.5)
      const cell = y * page.width + x
      coverage[cell] = Math.max(coverage[cell], covered)
    }
  }
}
