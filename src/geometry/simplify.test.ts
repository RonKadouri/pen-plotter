import { describe, expect, test } from 'vitest'
import type { Point, Stroke } from '../core/types'
import { simplifyStrokes } from './simplify'
import { createDice, dot, line, loop, strayDistance, timed, wander } from './testkit'
import type { Dice } from './testkit'

const TOLERANCE = 0.05
const ROUNDING = 1e-9

const simplify = (stroke: Stroke, tolerance?: number): Stroke => simplifyStrokes([stroke], tolerance)[0]

const ring = (radius: number, corners: number): Stroke => ({
  points: Array.from({ length: corners }, (_, i): Point => {
    const angle = (2 * Math.PI * i) / corners
    return { x: 50 + radius * Math.cos(angle), y: 50 + radius * Math.sin(angle) }
  }),
  closed: true,
  pen: 0,
})

describe('simplifyStrokes', () => {
  test('drops points that lie on a straight line', () => {
    expect(simplify(line([0, 0], [1, 0], [2, 0], [10, 0]))).toEqual(line([0, 0], [10, 0]))
  })

  test('draws the limit at 0.05 mm', () => {
    expect(simplify(line([0, 0], [5, 0.049], [10, 0]))).toEqual(line([0, 0], [10, 0]))
    expect(simplify(line([0, 0], [5, 0.051], [10, 0])).points).toHaveLength(3)
  })

  test('keeps the tip of a line that turns straight back', () => {
    const strokes = [line([0, 0], [10, 0], [5, 0]), line([0, 0], [10, 0], [0, 0]), line([5, 0], [0, 0], [10, 0])]
    strokes.forEach((stroke) => expect(simplify(stroke)).toBe(stroke))
  })

  test('finds the corners of a loop, wherever it starts', () => {
    const stroke = loop([5, 0], [10, 0], [10, 5], [10, 10], [3, 10], [0, 10], [0, 1], [0, 0], [1, 0])
    expect(simplify(stroke)).toEqual(loop([10, 0], [10, 10], [0, 10], [0, 0]))
  })

  test('draws a loop that is thinner than the tolerance as one line', () => {
    expect(simplify(loop([0, 0], [10, 0], [20, 0], [20, 0.03], [10, 0.03], [0, 0.03])).closed).toBe(false)
  })

  test('draws a loop that is smaller than the tolerance as a line across it, not as a dot', () => {
    const { points, closed } = simplify(ring(0.02, 30))
    expect(closed).toBe(false)
    expect(points).toHaveLength(2)
    expect(Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y)).toBeCloseTo(0.04, 3)
  })

  test('returns a stroke with nothing to drop as it came', () => {
    const strokes = [dot(5, 5), line([0, 0], [10, 0]), line([0, 0], [10, 0], [10, 10]), loop([0, 0], [9, 0], [9, 9]), line()]
    simplifyStrokes(strokes).forEach((stroke, i) => expect(stroke).toBe(strokes[i]))
  })

  test('takes another tolerance when asked, zero included', () => {
    const stroke = line([0, 0], [5, 0.4], [10, 0], [15, 0], [20, 0])
    expect(simplify(stroke, 0.5)).toEqual(line([0, 0], [20, 0]))
    expect(simplify(stroke, 0)).toEqual(line([0, 0], [5, 0.4], [10, 0], [20, 0]))
    expect(() => simplify(stroke, NaN)).toThrow(RangeError)
    expect(() => simplify(stroke, -0.1)).toThrow(RangeError)
  })

  test('never moves a line by more than the tolerance, and keeps the ends', () => {
    const dice = createDice(30)
    for (let round = 0; round < 50; round++) {
      const stroke = shakyStroke(dice)
      const tolerance = dice.pick([undefined, 0.01, 0.3])
      const result = simplify(stroke, tolerance)
      const apart = Math.max(strayDistance(stroke, result, 0.1), strayDistance(result, stroke, 0.1))
      expect(apart, `round ${round}`).toBeLessThanOrEqual((tolerance ?? TOLERANCE) + ROUNDING)
      expect(isPickedFrom(result.points, stroke.points), `round ${round} keeps points and their order`).toBe(true)
      if (stroke.closed) continue
      expect(result.points[0]).toBe(stroke.points[0])
      expect(result.points.at(-1)).toBe(stroke.points.at(-1))
    }
  })

  test('takes most points out of a finely drawn circle and leaves it closed', () => {
    const circle = ring(20, 3000)
    const result = simplify(circle)
    expect(result.closed).toBe(true)
    expect(result.points.length).toBeLessThan(80)
    expect(strayDistance(circle, result, 0.1)).toBeLessThanOrEqual(TOLERANCE + ROUNDING)
  })

  test('straightens a scan’s fine jitter', () => {
    const points = Array.from({ length: 1000 }, (_, i) => ({ x: i * 0.1, y: i % 2 === 0 ? 0 : 0.03 }))
    expect(simplify({ points, closed: false, pen: 0 }).points).toHaveLength(2)
  })

  test('handles very long strokes, and zigzags that split badly', () => {
    const dice = createDice(31)
    const long: Stroke = { points: wander(dice, 100_000, 0.2), closed: false, pen: 0 }
    const zigzag = Array.from({ length: 4000 }, (_, i) => ({ x: (i >> 1) % 2 === 0 ? 0 : 150, y: Math.ceil(i / 2) * 0.4 }))
    const { result, ms } = timed(() => simplifyStrokes([long, { points: zigzag, closed: false, pen: 0 }]))
    expect(ms).toBeLessThan(2000)
    expect(result[0].points.length).toBeLessThan(100_000)
    expect(result[1].points).toHaveLength(4000)
  })

  test('does not change its input', () => {
    const strokes = [line([0, 0], [1, 0], [2, 0]), loop([0, 0], [5, 0], [10, 0], [10, 10])]
    const before = structuredClone(strokes)
    simplifyStrokes(strokes)
    expect(strokes).toEqual(before)
  })
})

function shakyStroke(dice: Dice): Stroke {
  const shake = dice.pick([0, 0.02, 0.06, 0.5])
  const points = wander(dice, dice.integer(2, 120), dice.pick([0.1, 0.6, 3])).map(({ x, y }) => ({
    x: x + dice.number(-shake, shake),
    y: y + dice.number(-shake, shake),
  }))
  return { points, closed: dice.integer(0, 1) === 1, pen: 0 }
}

const isPickedFrom = (picked: readonly Point[], points: readonly Point[]): boolean => {
  const places = picked.map((p) => points.indexOf(p))
  return places.every((place, i) => place >= 0 && (i === 0 || place > places[i - 1]))
}
