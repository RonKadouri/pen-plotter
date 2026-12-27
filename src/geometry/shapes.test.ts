import { describe, expect, test } from 'vitest'
import type { Bounds, Placement, Point, Segment, Shape, SubPath } from '../core/types'
import { createPlacement } from './placement'
import { CURVE_TOLERANCE, placeShapes, shapesBounds } from './shapes'
import { createDice, distanceToInk } from './testkit'
import type { Dice } from './testkit'

const point = (x: number, y: number): Point => ({ x, y })
const lineTo = (x: number, y: number): Segment => ({ kind: 'line', to: point(x, y) })
const curveTo = (c1: Point, c2: Point, to: Point): Segment => ({ kind: 'cubic', c1, c2, to })
const path = (start: Point, segments: readonly Segment[], closed = false): SubPath => ({ start, segments, closed })
const shape = (...subPaths: readonly SubPath[]): Shape => ({ subPaths, fill: null })

/** Centred on its own middle and not scaled, so paper x equals drawing x and paper y is minus drawing y. */
const BOX: Bounds = { minX: -50, minY: -50, maxX: 50, maxY: 50 }
const AS_DRAWN: Placement = { scale: 1, rotationDeg: 0, centerX: 0, centerY: 0 }

const SQUARE_100 = shape(path(point(0, 0), [lineTo(100, 0), lineTo(100, 100), lineTo(0, 100)], true))
const ARCH = curveTo(point(0, 100), point(100, 100), point(100, 0))

const onCubic = (from: Point, c1: Point, c2: Point, to: Point, t: number): Point => {
  const mix = (a: number, b: number): number => a + (b - a) * t
  const mixPoints = (a: Point, b: Point): Point => point(mix(a.x, b.x), mix(a.y, b.y))
  // De Casteljau: repeated halfway points, a different route from the polynomial in curves.ts.
  const [a, b, c] = [mixPoints(from, c1), mixPoints(c1, c2), mixPoints(c2, to)]
  return mixPoints(mixPoints(a, b), mixPoints(b, c))
}

describe('shapesBounds', () => {
  test('is the exact box of a square', () => {
    expect(shapesBounds([SQUARE_100])).toEqual({ minX: 0, minY: 0, maxX: 100, maxY: 100 })
  })

  test('follows a curve, not its control points', () => {
    const bounds = shapesBounds([shape(path(point(0, 0), [ARCH]))])
    expect(bounds?.maxY).toBeCloseTo(75, 9)
    expect(bounds).toMatchObject({ minX: 0, minY: 0, maxX: 100 })
  })

  test('covers every shape, dots included', () => {
    const bounds = shapesBounds([SQUARE_100, shape(path(point(130, -20), []))])
    expect(bounds).toEqual({ minX: 0, minY: -20, maxX: 130, maxY: 100 })
  })

  test('is null when there is nothing', () => {
    expect(shapesBounds([])).toBeNull()
    expect(shapesBounds([shape()])).toBeNull()
    expect(shapesBounds([shape(path(point(NaN, 0), []))])).toBeNull()
  })

  test('ignores coordinates that are not numbers', () => {
    const broken = path(point(1, 1), [lineTo(NaN, 900), curveTo(point(Infinity, 0), point(0, 0), point(5, 7))])
    expect(shapesBounds([shape(broken)])).toEqual({ minX: 1, minY: 1, maxX: 5, maxY: 7 })
  })
})

describe('placeShapes', () => {
  test('keeps a 100 mm square exactly 100 mm, with y flipped and the first point not repeated', () => {
    const box = { minX: 0, minY: 0, maxX: 100, maxY: 100 }
    const [placed] = placeShapes([SQUARE_100], box, { ...AS_DRAWN, centerX: 90, centerY: 80 })
    expect(placed.strokes).toEqual([
      { points: [point(40, 130), point(140, 130), point(140, 30), point(40, 30)], closed: true, pen: 0 },
    ])
  })

  test('drops a closing point that repeats the start', () => {
    const triangle = path(point(0, 0), [lineTo(10, 0), lineTo(10, 10), lineTo(0, 0)], true)
    expect(placeShapes([shape(triangle)], BOX, AS_DRAWN)[0].strokes[0].points).toHaveLength(3)
  })

  test('turns a start without segments into a one-point dot, even when it is marked closed', () => {
    const dots = shape(path(point(5, 5), []), path(point(6, 6), [], true))
    const [placed] = placeShapes([dots], BOX, AS_DRAWN)
    expect(placed.strokes).toEqual([
      { points: [point(5, -5)], closed: false, pen: 0 },
      { points: [point(6, -6)], closed: false, pen: 0 },
    ])
  })

  test('keeps one entry per shape, with its fill rule', () => {
    const shapes: readonly Shape[] = [{ ...SQUARE_100, fill: 'evenodd' }, shape(), { ...SQUARE_100, fill: 'nonzero' }]
    expect(placeShapes(shapes, BOX, AS_DRAWN).map(({ fill }) => fill)).toEqual(['evenodd', null, 'nonzero'])
  })

  test('drops coordinates that are not numbers and keeps the rest', () => {
    const broken = shape(
      path(point(NaN, 0), [lineTo(1, 1), lineTo(Infinity, 2), lineTo(3, 3)]),
      path(point(0, 0), [curveTo(point(NaN, 0), point(1, 1), point(8, 8))]),
      path(point(0, NaN), []),
    )
    const [placed] = placeShapes([broken], BOX, AS_DRAWN)
    expect(placed.strokes.map(({ points }) => points)).toEqual([
      [point(1, -1), point(3, -3)],
      [point(0, 0), point(8, -8)],
    ])
  })

  test('never passes on a point that is not a number, even from a broken placement', () => {
    for (const scale of [NaN, Infinity, 1e308]) {
      const placed = placeShapes([SQUARE_100, shape(path(point(0, 0), [ARCH]))], BOX, { ...AS_DRAWN, scale })
      const points = placed.flatMap(({ strokes }) => strokes.flatMap((stroke) => stroke.points))
      expect(points.every(({ x, y }) => Number.isFinite(x) && Number.isFinite(y))).toBe(true)
    }
  })

  test('refuses a tolerance that cannot be met', () => {
    expect(() => placeShapes([SQUARE_100], BOX, AS_DRAWN, 0)).toThrow(RangeError)
    expect(() => placeShapes([SQUARE_100], BOX, AS_DRAWN, NaN)).toThrow(RangeError)
  })

  test('measures the tolerance on the paper, however much the drawing is enlarged or turned', () => {
    const dice = createDice(3)
    for (let round = 0; round < 120; round++) {
      const { from, c1, c2, to } = randomCurve(dice)
      const placement: Placement = {
        scale: dice.pick([0.05, 0.7, 3, 25]),
        rotationDeg: dice.number(-180, 180),
        centerX: dice.number(0, 180),
        centerY: dice.number(0, 180),
      }
      const tolerance = dice.pick([undefined, 0.01, 0.3])
      const [placed] = placeShapes([shape(path(from, [curveTo(c1, c2, to)]))], BOX, placement, tolerance)
      const { toPaper } = createPlacement(BOX, placement)
      for (let i = 0; i <= 200; i++) {
        const stray = distanceToInk(toPaper(onCubic(from, c1, c2, to, i / 200)), placed.strokes[0])
        expect(stray, `round ${round}`).toBeLessThanOrEqual((tolerance ?? CURVE_TOLERANCE) + 1e-9)
      }
    }
  })

  test('agrees with shapesBounds on where the drawing ends', () => {
    const dice = createDice(4)
    for (let round = 0; round < 100; round++) {
      const [first, second] = [randomCurve(dice), randomCurve(dice)]
      const middle = lineTo(dice.number(-50, 50), 0)
      const segments = [curveTo(first.c1, first.c2, first.to), middle, curveTo(second.c1, second.c2, second.to)]
      const shapes = [shape(path(first.from, segments))]
      const box = shapesBounds(shapes) ?? BOX
      const points = placeShapes(shapes, box, AS_DRAWN)[0].strokes[0].points
      const [width, height] = [box.maxX - box.minX, box.maxY - box.minY]
      const reachX = Math.max(...points.map(({ x }) => Math.abs(x)))
      const reachY = Math.max(...points.map(({ y }) => Math.abs(y)))
      expect(reachX).toBeLessThanOrEqual(width / 2 + 1e-9)
      expect(reachY).toBeLessThanOrEqual(height / 2 + 1e-9)
      expect(reachX).toBeGreaterThan(width / 2 - CURVE_TOLERANCE - 1e-9)
      expect(reachY).toBeGreaterThan(height / 2 - CURVE_TOLERANCE - 1e-9)
    }
  })

  test('does not change its input', () => {
    const before = structuredClone(SQUARE_100)
    placeShapes([SQUARE_100], BOX, { ...AS_DRAWN, scale: 3, rotationDeg: 20 })
    expect(SQUARE_100).toEqual(before)
  })
})

function randomCurve(dice: Dice): { from: Point; c1: Point; c2: Point; to: Point } {
  return { from: dice.point(-50, 50), c1: dice.point(-50, 50), c2: dice.point(-50, 50), to: dice.point(-50, 50) }
}
