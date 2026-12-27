import { describe, expect, test } from 'vitest'
import type { Point, Segment, Shape, SubPath } from '../core/types'
import { convexHull, inkBox } from './hull'
import { fitScale, placedBounds } from './placement'
import { boundsOf } from './points'
import { placeShapes, shapesBounds } from './shapes'
import { createDice } from './testkit'

const at = (x: number, y: number): Point => ({ x, y })
const shape = (...subPaths: readonly SubPath[]): Shape => ({ subPaths, fill: null })
const lines = (start: Point, ...points: readonly Point[]): SubPath => ({ start, segments: points.map((to) => ({ kind: 'line', to })), closed: false })

/** Four curves, as every program writes a circle. They stay within 0.03% of its radius. */
function circle({ x, y }: Point, r: number): SubPath {
  const k = r * 0.5522847498
  const curve = (c1: Point, c2: Point, to: Point): Segment => ({ kind: 'cubic', c1, c2, to })
  return {
    start: at(x + r, y),
    segments: [
      curve(at(x + r, y + k), at(x + k, y + r), at(x, y + r)),
      curve(at(x - k, y + r), at(x - r, y + k), at(x - r, y)),
      curve(at(x - r, y - k), at(x - k, y - r), at(x, y - r)),
      curve(at(x + k, y - r), at(x + r, y - k), at(x + r, y)),
    ],
    closed: true,
  }
}

function boxOf(shapes: readonly Shape[]) {
  const box = inkBox(shapes)
  if (!box) throw new Error('There is no ink')
  return box
}

describe('convexHull', () => {
  test('keeps the outermost corners only', () => {
    const hull = convexHull([at(0, 0), at(5, 5), at(10, 0), at(5, 0), at(10, 10), at(0, 10), at(0, 0), at(3, 8)])
    expect(hull).toHaveLength(4)
    expect(hull).toEqual(expect.arrayContaining([at(0, 0), at(10, 0), at(10, 10), at(0, 10)]))
  })

  test('of points on one line is its two ends, and of one point that point', () => {
    expect(convexHull([at(1, 1), at(3, 3), at(2, 2)])).toEqual([at(1, 1), at(3, 3)])
    expect(convexHull([at(4, 4), at(4, 4)])).toEqual([at(4, 4)])
    expect(convexHull([])).toEqual([])
  })

  test('leaves out what is not a number', () => {
    expect(convexHull([at(0, 0), at(NaN, 5), at(1, 0), at(0, Infinity)])).toEqual([at(0, 0), at(1, 0)])
  })
})

describe('inkBox', () => {
  test('is the box of shapesBounds, and nothing when there is no ink', () => {
    const shapes = [shape(circle(at(20, 30), 7)), shape(lines(at(0, 0), at(50, 3)))]
    expect(inkBox(shapes)).toMatchObject(shapesBounds(shapes) ?? {})
    expect(inkBox([shape()])).toBeNull()
  })

  test.each([0, 10, 45, 90, 137.5, -60])('a circle of 40 mm measures 40 mm at %f degrees, also when it is made ten times larger', (rotationDeg) => {
    const box = boxOf([shape(circle(at(35, 80), 20))])
    for (const scale of [1, 10]) {
      const { minX, minY, maxX, maxY } = placedBounds(box, { scale, rotationDeg, centerX: 50, centerY: 60 })
      expect(Math.abs(maxX - minX - 40 * scale)).toBeLessThan(0.03 * scale)
      expect(Math.abs(maxY - minY - 40 * scale)).toBeLessThan(0.03 * scale)
      expect([(minX + maxX) / 2, (minY + maxY) / 2]).toEqual([expect.closeTo(50, 1), expect.closeTo(60, 1)])
    }
  })

  test('a triangle turned by 45 degrees lies where its corners do, and not around the middle it is turned about', () => {
    const box = boxOf([shape(lines(at(0, 0), at(0, 40), at(40, 40), at(0, 0)))])
    const { minX, minY, maxX, maxY } = placedBounds(box, { scale: 1, rotationDeg: 45, centerX: 0, centerY: 0 })
    const half = 20 * Math.SQRT2
    // Clockwise, the corner at the bottom left goes to the left and the long side ends up standing.
    expect([minX, minY, maxX, maxY]).toEqual([-half, -half, 0, half].map((value) => expect.closeTo(value, 6)))
    expect(fitScale(box, { minX: 0, minY: 0, maxX: half, maxY: 400 }, 45)).toBeCloseTo(1, 6)
  })

  test('agrees with the placed ink of 60 random drawings to 0.05 mm, at any angle and up to 400 mm', () => {
    const dice = createDice(11)
    for (let round = 0; round < 60; round++) {
      const near = (): Point => dice.point(0, 80)
      const segment = (): Segment => (dice.integer(0, 1) === 0 ? { kind: 'line', to: near() } : { kind: 'cubic', c1: near(), c2: near(), to: near() })
      const shapes = [shape({ start: near(), segments: Array.from({ length: dice.integer(1, 5) }, segment), closed: false })]
      const box = boxOf(shapes)
      const placement = { scale: dice.number(0.1, 5), rotationDeg: dice.number(-180, 180), centerX: 100, centerY: 100 }
      const ink = boundsOf(placeShapes(shapes, box, placement, 0.001).flatMap(({ strokes }) => strokes.flatMap(({ points }) => points)))
      const said = placedBounds(box, placement)
      for (const side of ['minX', 'minY', 'maxX', 'maxY'] as const) expect(Math.abs(said[side] - (ink?.[side] ?? NaN)), `round ${round}, ${side}`).toBeLessThan(0.05)
    }
  })

  test('takes a moment for 200,000 curves', () => {
    const shapes = Array.from({ length: 50_000 }, (_, i) => shape(circle(at((i % 250) * 2, Math.floor(i / 250) * 2), 1)))
    const started = performance.now()
    expect(boxOf(shapes).hull?.length).toBeLessThan(5000)
    expect(performance.now() - started).toBeLessThan(3000)
  })
})
