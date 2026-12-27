import { describe, expect, test } from 'vitest'
import type { Point, Stroke } from '../core/types'
import { isSamePath } from './samePath'
import { createDice, line, loop, square, strayDistance, wander } from './testkit'
import type { Dice } from './testkit'

const LIMIT = 0.05

const circle = (radius: number, corners: number, startAngle = 0): Stroke => {
  const angles = Array.from({ length: corners }, (_, i) => startAngle + (2 * Math.PI * i) / corners)
  return loop(...angles.map((angle) => [50 + radius * Math.cos(angle), 50 + radius * Math.sin(angle)] as const))
}

const isSame = (a: Stroke, b: Stroke): boolean => {
  const forth = isSamePath(a, b, LIMIT)
  expect(isSamePath(b, a, LIMIT), 'the answer does not depend on the order').toBe(forth)
  return forth
}

describe('isSamePath', () => {
  test('knows a line drawn backwards', () => {
    expect(isSame(line([0, 0], [10, 0], [10, 5]), line([10, 5], [10, 0], [0, 0]))).toBe(true)
  })

  test('knows a loop that starts elsewhere or runs the other way', () => {
    const corners = [[0, 0], [10, 0], [10, 10], [0, 10]] as const
    const [a, b, c, d] = corners
    expect(isSame(loop(a, b, c, d), loop(c, d, a, b))).toBe(true)
    expect(isSame(loop(a, b, c, d), loop(b, a, d, c))).toBe(true)
    expect(isSame(loop(a, b, c, d), loop([5, 0], b, c, d, a))).toBe(true)
  })

  test('knows a loop drawn as a line that returns to its start', () => {
    expect(isSame(square(0, 0, 10), line([0, 0], [10, 0], [10, 10], [0, 10], [0, 0]))).toBe(true)
  })

  test('knows a line with extra points on it', () => {
    expect(isSame(line([0, 0], [100, 0]), line([0, 0], [0.01, 0], [30, 0], [99, 0], [100, 0]))).toBe(true)
  })

  test('knows a circle that was split into lines differently', () => {
    expect(isSame(circle(20, 72), circle(20, 100, 0.3))).toBe(true)
  })

  test('tells apart two loops through the same corners', () => {
    const hourglass = loop([0, 0], [10, 0], [0, 10], [10, 10])
    expect(isSame(square(0, 0, 10), hourglass)).toBe(false)
  })

  test('tells a square from the same square with one side missing', () => {
    expect(isSame(square(0, 0, 10), line([0, 0], [10, 0], [10, 10], [0, 10]))).toBe(false)
  })

  test('tells a line from a longer one, whichever comes first', () => {
    expect(isSame(line([0, 0], [10, 0]), line([0, 0], [10.2, 0]))).toBe(false)
    expect(isSame(line([0, 0], [10, 0]), line([0, 0], [5, 0]))).toBe(false)
  })

  test('tells a straight line from one with a small bump in the middle', () => {
    expect(isSame(line([0, 0], [10, 0]), line([0, 0], [4, 0], [5, 0.06], [6, 0], [10, 0]))).toBe(false)
    expect(isSame(line([0, 0], [10, 0]), line([0, 0], [4, 0], [5, 0.04], [6, 0], [10, 0]))).toBe(true)
  })

  test('draws the limit at the given distance', () => {
    expect(isSame(line([0, 0], [10, 0]), line([0, 0.049], [10, 0.049]))).toBe(true)
    expect(isSame(line([0, 0], [10, 0]), line([0, 0.051], [10, 0.051]))).toBe(false)
    expect(isSame(line([0, 0], [10, 0]), line([0, 0.4], [10, 0.4]))).toBe(false)
  })

  test('agrees with a brute-force measurement, close to the limit too', () => {
    const dice = createDice(11)
    const step = 0.02
    const counts = { same: 0, different: 0 }
    for (let round = 0; round < 100; round++) {
      const original: Stroke = { points: wander(dice, 12, 1.5), closed: dice.integer(0, 1) === 1, pen: 0 }
      const copy = redraw(dice, original, dice.pick([0.02, 0.04, 0.05, 0.06, 0.1]))
      const apart = Math.max(strayDistance(original, copy, step), strayDistance(copy, original, step))
      if (Math.abs(apart - LIMIT) < step / 2) continue
      expect(isSame(original, copy), `round ${round}, ${apart} apart`).toBe(apart < LIMIT)
      counts[apart < LIMIT ? 'same' : 'different'] += 1
    }
    expect(Math.min(counts.same, counts.different)).toBeGreaterThan(15)
  })
})

/** The same line as another program might write it: moved a little, more points, other start, other direction. */
function redraw(dice: Dice, { points, closed, pen }: Stroke, wobble: number): Stroke {
  const extra = points.flatMap((p, i) => {
    const next = points[i + 1] ?? (closed ? points[0] : p)
    const t = dice.number(0.1, 0.9)
    return next === p ? [p] : [p, { x: p.x + (next.x - p.x) * t, y: p.y + (next.y - p.y) * t }]
  })
  const start = closed ? dice.integer(0, extra.length - 1) : 0
  const turned = [...extra.slice(start), ...extra.slice(0, start)]
  const moved = turned.map(({ x, y }): Point => {
    const angle = dice.number(0, 2 * Math.PI)
    const reach = dice.number(0, wobble)
    return { x: x + reach * Math.cos(angle), y: y + reach * Math.sin(angle) }
  })
  return { points: dice.integer(0, 1) === 1 ? moved.toReversed() : moved, closed, pen }
}
