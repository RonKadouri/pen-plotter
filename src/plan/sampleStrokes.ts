/** Seeded drawings for the tests: the same seed always gives the same strokes, so a failure can be repeated. */
import type { Point, Stroke } from '../core/types'

type Pair = readonly [x: number, y: number]
export type Random = () => number

/** The part of a full sheet the pen can reach with the default profile, mm. */
const WIDTH = 180
const HEIGHT = 164

const toPoint = ([x, y]: Pair): Point => ({ x, y })

export const line = (...pairs: readonly Pair[]): Stroke => ({ points: pairs.map(toPoint), closed: false, pen: 0 })
export const loop = (...pairs: readonly Pair[]): Stroke => ({ points: pairs.map(toPoint), closed: true, pen: 0 })
export const dot = (x: number, y: number): Stroke => line([x, y])

/** The mulberry32 generator. */
export function seededRandom(seed: number): Random {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32
  }
}

const times = <T>(count: number, make: (index: number) => T): readonly T[] =>
  Array.from({ length: count }, (_, index) => make(index))

const clamp = (value: number, max: number): number => Math.min(max, Math.max(0, value))

const somewhere = (random: Random): Pair => [random() * WIDTH, random() * HEIGHT]

/** A path that wanders off from `from` in steps of about `step` millimetres. */
function wander(from: Pair, count: number, step: number, random: Random): readonly Pair[] {
  const pairs: Pair[] = [from]
  let heading = random() * 2 * Math.PI
  while (pairs.length < count) {
    const [x, y] = pairs[pairs.length - 1]
    heading += random() - 0.5
    pairs.push([clamp(x + Math.cos(heading) * step, WIDTH), clamp(y + Math.sin(heading) * step, HEIGHT)])
  }
  return pairs
}

/** Straight lines of up to 20 mm, anywhere on the sheet. */
export const randomLines = (count: number, random: Random): readonly Stroke[] =>
  times(count, () => line(...wander(somewhere(random), 2, random() * 20, random)))

/** Curves of `pointsEach` points. Every third one is closed. */
export const randomCurves = (count: number, pointsEach: number, random: Random): readonly Stroke[] =>
  times(count, (index) => {
    const pairs = wander(somewhere(random), pointsEach, 0.8, random)
    return index % 3 === 0 ? loop(...pairs) : line(...pairs)
  })

/** Everything a drawing can hold, including dots, closed dots and exact repeats. */
export function mixedStrokes(count: number, random: Random): readonly Stroke[] {
  const strokes: Stroke[] = []
  while (strokes.length < count) {
    const kind = Math.floor(random() * 5)
    const pairs = wander(somewhere(random), 2 + Math.floor(random() * 8), random() * 6, random)
    if (kind === 0) strokes.push(line(pairs[0]))
    else if (kind === 1) strokes.push(loop(pairs[0]))
    else if (kind === 2) strokes.push(loop(...pairs))
    else if (kind === 3 && strokes.length > 0) strokes.push(strokes[Math.floor(random() * strokes.length)])
    else strokes.push(line(...pairs))
  }
  return strokes
}

/**
 * Hatching as a photo gives it: rows 0.4 mm apart, broken up by the light areas,
 * and every piece drawn from left to right.
 */
export function hatchLines(count: number, random: Random): readonly Stroke[] {
  const strokes: Stroke[] = []
  let x = 0
  let y = 0
  while (strokes.length < count) {
    const end = Math.min(WIDTH, x + 1 + random() * 6)
    strokes.push(line([x, y], [end, y]))
    x = end + 0.5 + random() * 3
    if (x < WIDTH - 1) continue
    x = random() * 3
    y = (y + 0.4) % HEIGHT
  }
  return strokes
}

/** Lines of small letters in reading order, each letter one to three short strokes, a few of them closed. */
export function textStrokes(count: number, random: Random): readonly Stroke[] {
  const size = 4
  const perLine = Math.floor(WIDTH / size)
  const strokes: Stroke[] = []
  for (let letter = 0; strokes.length < count; letter += 1) {
    const isSpace = random() < 0.17
    if (isSpace) continue
    const left = (letter % perLine) * size
    const bottom = HEIGHT - 6 - Math.floor(letter / perLine) * size * 1.8
    const partCount = 1 + Math.floor(random() * 3)
    for (let part = 0; part < partCount; part += 1) {
      const from: Pair = [left + random() * size * 0.7, bottom + random() * size]
      const pairs = wander(from, 3 + Math.floor(random() * 6), 0.7, random)
      strokes.push(random() < 0.2 ? loop(...pairs) : line(...pairs))
    }
  }
  return strokes.slice(0, count)
}
