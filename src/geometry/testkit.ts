/**
 * Helpers for this folder's tests. They measure by brute force and share no code
 * with the geometry they check, so a mistake there cannot hide itself here.
 */
import type { Point, Stroke } from '../core/types'

type Pair = readonly [number, number]

const toPoint = ([x, y]: Pair): Point => ({ x, y })

export const line = (...pairs: readonly Pair[]): Stroke => ({ points: pairs.map(toPoint), closed: false, pen: 0 })
export const loop = (...pairs: readonly Pair[]): Stroke => ({ points: pairs.map(toPoint), closed: true, pen: 0 })
export const dot = (x: number, y: number): Stroke => line([x, y])

/** An upright square loop with its lower left corner at (x, y). */
export const square = (x: number, y: number, side: number): Stroke =>
  loop([x, y], [x + side, y], [x + side, y + side], [x, y + side])

export interface Dice {
  readonly number: (min: number, max: number) => number
  /** Both ends included. */
  readonly integer: (min: number, max: number) => number
  readonly pick: <T>(items: readonly T[]) => T
  readonly point: (min: number, max: number) => Point
}

/** Repeatable random numbers (mulberry32), so a failure can be replayed from its seed. */
export function createDice(seed: number): Dice {
  let state = seed
  const bits32 = (): number => {
    state = (state + 0x6d2b79f5) | 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return (mixed ^ (mixed >>> 14)) >>> 0
  }
  // All 53 bits of a number are random. With only 32 the sums come out exact, and rounding faults stay hidden.
  const next = (): number => (bits32() * 2 ** 21 + (bits32() >>> 11)) / 2 ** 53
  const number = (min: number, max: number): number => min + next() * (max - min)
  const integer = (min: number, max: number): number => Math.floor(number(min, max + 1))
  return {
    number,
    integer,
    pick: (items) => items[integer(0, items.length - 1)],
    point: (min, max) => ({ x: number(min, max), y: number(min, max) }),
  }
}

/** A line that wanders like a hand-drawn one: many short steps that slowly change direction. */
export function wander(dice: Dice, steps: number, stepLength: number): readonly Point[] {
  const points = [dice.point(20, 80)]
  let heading = dice.number(0, 2 * Math.PI)
  for (let i = 0; i < steps; i++) {
    heading += dice.number(-0.5, 0.5)
    const { x, y } = points[i]
    points.push({ x: x + stepLength * Math.cos(heading), y: y + stepLength * Math.sin(heading) })
  }
  return points
}

const wayRound = ({ points, closed }: Stroke): readonly Point[] => (closed ? [...points, points[0]] : points)

/** The length of the ink, the way back of a closed stroke included. */
export function inkLength(stroke: Stroke): number {
  const path = wayRound(stroke)
  return path.slice(1).reduce((sum, { x, y }, i) => sum + Math.hypot(x - path[i].x, y - path[i].y), 0)
}

/** Points along the ink, corners included, no further than `step` apart. */
export function samples(stroke: Stroke, step: number): readonly Point[] {
  const path = wayRound(stroke)
  const found: Point[] = [path[0]]
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1], path[i]]
    const pieces = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / step))
    for (let k = 1; k <= pieces; k++) {
      found.push({ x: a.x + ((b.x - a.x) * k) / pieces, y: a.y + ((b.y - a.y) * k) / pieces })
    }
  }
  return found
}

/** Math.hypot is several times slower, and these helpers call it millions of times. */
const size = (x: number, y: number): number => Math.sqrt(x * x + y * y)

function distanceToPiece(p: Point, a: Point, b: Point): number {
  const length = size(b.x - a.x, b.y - a.y)
  const toStart = size(p.x - a.x, p.y - a.y)
  if (length === 0) return toStart
  const along = ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / length
  if (along <= 0) return toStart
  if (along >= length) return size(p.x - b.x, p.y - b.y)
  return Math.abs((p.x - a.x) * (b.y - a.y) - (p.y - a.y) * (b.x - a.x)) / length
}

export function distanceToInk(p: Point, stroke: Stroke): number {
  const path = wayRound(stroke)
  let nearest = size(p.x - path[0].x, p.y - path[0].y)
  for (let i = 1; i < path.length; i++) nearest = Math.min(nearest, distanceToPiece(p, path[i - 1], path[i]))
  return nearest
}

/** How far `stroke` gets from `other` at its worst point. */
export function strayDistance(stroke: Stroke, other: Stroke, step: number): number {
  return samples(stroke, step).reduce((worst, p) => Math.max(worst, distanceToInk(p, other)), 0)
}

export interface Timed<T> {
  readonly result: T
  /** Milliseconds this thread was at work. Waiting for a busy machine does not count, so no limit fails by chance. */
  readonly ms: number
}

export function timed<T>(run: () => T): Timed<T> {
  const before = process.threadCpuUsage()
  const result = run()
  const { user, system } = process.threadCpuUsage(before)
  return { result, ms: (user + system) / 1000 }
}

/** Turns around `p`, by adding up angles: a slow method that has nothing in common with scan lines. */
export function windingNumber(p: Point, outlines: readonly Stroke[]): number {
  let angle = 0
  for (const { points } of outlines) {
    for (let i = 0; i < points.length; i++) {
      const [a, b] = [points[i], points[(i + 1) % points.length]]
      const [ax, ay, bx, by] = [a.x - p.x, a.y - p.y, b.x - p.x, b.y - p.y]
      angle += Math.atan2(ax * by - ay * bx, ax * bx + ay * by)
    }
  }
  return Math.round(angle / (2 * Math.PI))
}
