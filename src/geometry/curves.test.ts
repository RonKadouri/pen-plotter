import { describe, expect, test } from 'vitest'
import type { Point } from '../core/types'
import { flattenCubic, pointOnCubic, turningPoints } from './curves'
import type { Cubic } from './curves'
import { createDice, distanceToInk } from './testkit'
import type { Dice } from './testkit'

const TOLERANCE = 0.05
const ROUNDING = 1e-9

/** An arch 100 wide whose control points are 100 high. The curve itself only reaches 75. */
const ARCH: Cubic = { from: { x: 0, y: 0 }, c1: { x: 0, y: 100 }, c2: { x: 100, y: 100 }, to: { x: 100, y: 0 } }

const randomCubic = (dice: Dice, size: number): Cubic => ({
  from: dice.point(-size, size),
  c1: dice.point(-size, size),
  c2: dice.point(-size, size),
  to: dice.point(-size, size),
})

const curveSamples = (curve: Cubic, count: number): readonly Point[] =>
  Array.from({ length: count + 1 }, (_, i) => pointOnCubic(curve, i / count))

describe('flattenCubic', () => {
  test('keeps every curve within the tolerance, whatever its size', () => {
    const dice = createDice(1)
    for (let round = 0; round < 100; round++) {
      const curve = randomCubic(dice, dice.pick([0.1, 2, 40, 180, 2000]))
      const polyline = { points: [curve.from, ...flattenCubic(curve, TOLERANCE)], closed: false, pen: 0 }
      const worst = Math.max(...curveSamples(curve, 400).map((p) => distanceToInk(p, polyline)))
      expect(worst, `round ${round}`).toBeLessThanOrEqual(TOLERANCE + ROUNDING)
    }
  })

  test('puts every point on the curve itself, in order', () => {
    const points = flattenCubic(ARCH, TOLERANCE)
    points.forEach((p, i) => {
      const onCurve = pointOnCubic(ARCH, (i + 1) / points.length)
      expect(Math.hypot(p.x - onCurve.x, p.y - onCurve.y)).toBeLessThan(ROUNDING)
    })
  })

  test('ends exactly on the end point, so the next piece starts where this one stopped', () => {
    const curve = { ...ARCH, to: { x: 0.1 + 0.2, y: 1 / 3 } }
    expect(flattenCubic(curve, TOLERANCE).at(-1)).toBe(curve.to)
  })

  test('does not split a straight, evenly spaced curve', () => {
    const straight: Cubic = { from: { x: 0, y: 0 }, c1: { x: 10, y: 5 }, c2: { x: 20, y: 10 }, to: { x: 30, y: 15 } }
    expect(flattenCubic(straight, TOLERANCE)).toEqual([straight.to])
  })

  test('uses fewer points when the tolerance is looser', () => {
    expect(flattenCubic(ARCH, 1).length).toBeLessThan(flattenCubic(ARCH, TOLERANCE).length)
  })

  test('stops at a fixed number of points when a broken file gives absurd sizes', () => {
    expect(flattenCubic({ ...ARCH, c1: { x: 1e200, y: 0 } }, TOLERANCE).length).toBeLessThanOrEqual(4096)
    expect(flattenCubic({ ...ARCH, c1: { x: Infinity, y: 0 } }, TOLERANCE).length).toBeLessThanOrEqual(4096)
  })

  test('gives only the end point when a control point is not a number', () => {
    expect(flattenCubic({ ...ARCH, c2: { x: NaN, y: 0 } }, TOLERANCE)).toEqual([ARCH.to])
  })
})

describe('turningPoints', () => {
  test('finds the top of an arch, well below its control points', () => {
    const points = turningPoints(ARCH)
    expect(points).toHaveLength(1)
    expect(points[0].x).toBeCloseTo(50, 9)
    expect(points[0].y).toBeCloseTo(75, 9)
  })

  test('finds nothing on a curve that only runs one way', () => {
    const steady: Cubic = { from: { x: 0, y: 0 }, c1: { x: 5, y: 1 }, c2: { x: 10, y: 4 }, to: { x: 20, y: 9 } }
    expect(turningPoints(steady)).toEqual([])
    expect(turningPoints({ from: ARCH.from, c1: ARCH.from, c2: ARCH.from, to: ARCH.from })).toEqual([])
  })

  test('leaves no part of a random curve outside the box it gives', () => {
    const dice = createDice(2)
    for (let round = 0; round < 300; round++) {
      const curve = randomCubic(dice, 100)
      const extremes = [curve.from, curve.to, ...turningPoints(curve)]
      const along = curveSamples(curve, 200)
      for (const axis of ['x', 'y'] as const) {
        const [given, needed] = [extremes, along].map((points) => points.map((p) => p[axis]))
        expect(Math.min(...needed), `round ${round}`).toBeGreaterThanOrEqual(Math.min(...given) - ROUNDING)
        expect(Math.max(...needed), `round ${round}`).toBeLessThanOrEqual(Math.max(...given) + ROUNDING)
      }
    }
  })
})
