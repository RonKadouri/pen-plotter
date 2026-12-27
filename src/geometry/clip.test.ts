import { describe, expect, test } from 'vitest'
import type { Bounds, Point, Stroke } from '../core/types'
import { clipStrokes } from './clip'
import { createDice, distanceToInk, dot, inkLength, line, loop, samples, wander } from './testkit'

const AREA: Bounds = { minX: 0, minY: 0, maxX: 100, maxY: 80 }
const EDGE_TOLERANCE = 0.005

const isInside = ({ x, y }: Point, area: Bounds, margin = 0): boolean =>
  x >= area.minX + margin && x <= area.maxX - margin && y >= area.minY + margin && y <= area.maxY - margin

describe('clipStrokes', () => {
  test('returns an untouched stroke as it came, on the edge included', () => {
    const strokes = [line([10, 10], [90, 70]), line([0, 0], [100, 0], [100, 80]), loop([5, 5], [9, 5], [9, 9])]
    const result = clipStrokes(strokes, AREA)
    expect(result.clipped).toBe(0)
    result.strokes.forEach((stroke, i) => expect(stroke).toBe(strokes[i]))
  })

  test('cuts a line where it crosses the edge', () => {
    expect(clipStrokes([line([50, 40], [150, 40])], AREA)).toEqual({ strokes: [line([50, 40], [100, 40])], clipped: 1 })
    expect(clipStrokes([line([-50, 20], [150, 60])], AREA)).toEqual({ strokes: [line([0, 30], [100, 50])], clipped: 1 })
  })

  test('splits a line that leaves and comes back, and counts it once', () => {
    const wave = line([90, 10], [110, 10], [110, 20], [90, 20], [90, 30], [110, 30], [110, 40], [90, 40])
    const { strokes, clipped } = clipStrokes([wave], AREA)
    expect(strokes).toEqual([
      line([90, 10], [100, 10]),
      line([100, 20], [90, 20], [90, 30], [100, 30]),
      line([100, 40], [90, 40]),
    ])
    expect(clipped).toBe(1)
  })

  test('drops a line that stays outside, even one that passes a corner', () => {
    const outside = [line([-10, 10], [-10, 70]), line([-10, 5], [5, -10]), line([110, 90], [120, 100])]
    expect(clipStrokes(outside, AREA)).toEqual({ strokes: [], clipped: 3 })
  })

  test('makes no dot out of a line that only touches the edge or a corner', () => {
    const touching = [line([-10, 10], [0, 40], [-10, 70]), line([-10, 10], [10, -10]), line([0, 0], [-5, -5])]
    expect(clipStrokes(touching, AREA)).toEqual({ strokes: [], clipped: 3 })
  })

  test('opens a closed stroke, and keeps the piece through its start point whole', () => {
    const { strokes } = clipStrokes([loop([50, 50], [150, 50], [150, 70], [50, 70])], AREA)
    expect(strokes).toEqual([line([100, 70], [50, 70], [50, 50], [100, 50])])
  })

  test('cuts the closing side of a closed stroke too', () => {
    const { strokes } = clipStrokes([loop([-20, 10], [40, 10], [40, 60])], AREA)
    expect(strokes).toHaveLength(1)
    expect(strokes[0].closed).toBe(false)
    expect(strokes[0].points[0].x).toBe(0)
    expect(strokes[0].points.at(-1)?.x).toBe(0)
    expect(strokes[0].points.at(-1)?.y).toBeCloseTo(10 + 50 / 3, 9)
  })

  test('keeps a closed stroke closed when it is only a hair outside', () => {
    const { strokes, clipped } = clipStrokes([loop([-0.004, 10], [40, 10], [40, 80.005])], AREA)
    expect(strokes).toEqual([loop([0, 10], [40, 10], [40, 80])])
    expect(clipped).toBe(0)
  })

  test('moves a point that is a hair outside onto the edge, and still cuts one further out', () => {
    expect(clipStrokes([line([50, 40], [100.004, 40])], AREA)).toEqual({ strokes: [line([50, 40], [100, 40])], clipped: 0 })
    expect(clipStrokes([line([50, 40], [100.006, 40])], AREA)).toEqual({ strokes: [line([50, 40], [100, 40])], clipped: 1 })
  })

  test('counts 0.005 mm as a hair where rounding makes it a little more', () => {
    expect(50.005 - 50).toBeGreaterThan(EDGE_TOLERANCE)
    const area: Bounds = { ...AREA, maxX: 50 }
    expect(clipStrokes([line([20, 40], [50.005, 40])], area)).toEqual({ strokes: [line([20, 40], [50, 40])], clipped: 0 })
  })

  test('keeps or drops a dot whole', () => {
    const dots = [dot(50, 40), dot(0, 80), dot(100.004, -0.004), dot(100.006, 40), dot(500, 500)]
    expect(clipStrokes(dots, AREA)).toEqual({ strokes: [dot(50, 40), dot(0, 80), dot(100, 0)], clipped: 2 })
  })

  test('never lets out a point that is not a number', () => {
    const broken = [line([NaN, 10], [50, 50], [60, NaN], [70, 70]), line([10, 10], [Infinity, 10]), dot(NaN, NaN)]
    const { strokes, clipped } = clipStrokes(broken, AREA)
    expect(strokes.flatMap(({ points }) => points).every((p) => isInside(p, AREA))).toBe(true)
    expect(clipped).toBe(3)
  })

  test('passes on the corners inside as they are, to the last bit', () => {
    const dice = createDice(8)
    const inside = Array.from({ length: 500 }, () => dice.point(1, 79))
    const [piece] = clipStrokes([{ points: [...inside, { x: 500, y: 40 }], closed: false, pen: 0 }], AREA).strokes
    inside.forEach((point, i) => expect(piece.points[i]).toEqual(point))
  })

  test('keeps the pen of the stroke it cuts', () => {
    expect(clipStrokes([{ ...line([50, 40], [150, 40]), pen: 2 }], AREA).strokes[0].pen).toBe(2)
  })

  test('keeps every random line inside, loses no ink there and invents none', () => {
    const dice = createDice(6)
    for (let round = 0; round < 250; round++) {
      const area: Bounds = { minX: 30, minY: 30, maxX: dice.number(40, 70), maxY: dice.number(40, 70) }
      const points = wander(dice, dice.integer(1, 60), dice.pick([0.3, 3, 15]))
      const source: Stroke = { points, closed: dice.integer(0, 1) === 1, pen: 0 }
      const { strokes, clipped } = clipStrokes([source], area)

      const isAllInside = strokes.every((stroke) => stroke.points.every((p) => isInside(p, area)))
      expect(isAllInside, `round ${round} stays inside`).toBe(true)
      expect(clipped, `round ${round} count`).toBe(points.every((p) => isInside(p, area, -EDGE_TOLERANCE)) ? 0 : 1)

      const along = samples(source, 0.25)
      const isLost = (p: Point): boolean =>
        isInside(p, area, EDGE_TOLERANCE) && !strokes.some((stroke) => distanceToInk(p, stroke) < 2 * EDGE_TOLERANCE)
      expect(along.filter(isLost), `round ${round} ink lost`).toEqual([])

      const isInvented = (p: Point): boolean => distanceToInk(p, source) > 2 * EDGE_TOLERANCE
      expect(strokes.flatMap((stroke) => samples(stroke, 0.25)).filter(isInvented)).toEqual([])
    }
  })

  test('draws nothing twice: the pieces are as long as the part inside', () => {
    const dice = createDice(7)
    for (let round = 0; round < 100; round++) {
      const source: Stroke = { points: wander(dice, 40, 4), closed: dice.integer(0, 1) === 1, pen: 0 }
      const area: Bounds = { minX: 35, minY: 35, maxX: 65, maxY: 65 }
      const along = samples(source, 0.02)
      let expected = 0
      for (let i = 1; i < along.length; i++) {
        const middle = { x: (along[i - 1].x + along[i].x) / 2, y: (along[i - 1].y + along[i].y) / 2 }
        if (isInside(middle, area)) expected += Math.hypot(along[i].x - along[i - 1].x, along[i].y - along[i - 1].y)
      }
      const actual = clipStrokes([source], area).strokes.reduce((sum, stroke) => sum + inkLength(stroke), 0)
      expect(Math.abs(actual - expected), `round ${round}`).toBeLessThan(0.3)
    }
  })

  test('does not change its input', () => {
    const strokes = [line([50, 40], [100.004, 40]), loop([50, 50], [150, 50], [150, 70])]
    const before = structuredClone(strokes)
    clipStrokes(strokes, AREA)
    expect(strokes).toEqual(before)
  })

  test('cuts one very long stroke into very many pieces', () => {
    const points = Array.from({ length: 300_000 }, (_, i) => ({ x: i % 2 === 0 ? 90 : 110, y: (i * 80) / 300_000 }))
    const { strokes } = clipStrokes([{ points, closed: false, pen: 0 }], AREA)
    expect(strokes).toHaveLength(150_000)
  })
})
