import { describe, expect, test } from 'vitest'
import type { FillRule, HatchOptions, Point, Stroke } from '../core/types'
import { hatchShapes } from './hatch'
import type { PlacedShape } from './shapes'
import { createDice, distanceToInk, inkLength, loop, samples, square, windingNumber } from './testkit'
import type { Dice } from './testkit'

const LEVEL: HatchOptions = { angleDeg: 0, spacing: 1 }

const dark = (fill: FillRule, ...strokes: readonly Stroke[]): PlacedShape => ({ strokes, fill })
const white = (cover: FillRule, ...strokes: readonly Stroke[]): PlacedShape => ({ strokes, fill: null, cover })
const sheer = (...strokes: readonly Stroke[]): PlacedShape => ({ strokes, fill: 'nonzero', cover: null })

const reversed = (stroke: Stroke): Stroke => ({ ...stroke, points: stroke.points.toReversed() })
const lengthOf = (strokes: readonly Stroke[]): number => strokes.reduce((sum, stroke) => sum + inkLength(stroke), 0)

/** All points of the hatching, close together. */
const inkOf = (shapes: readonly PlacedShape[], hatch: HatchOptions = LEVEL): readonly Point[] =>
  hatchShapes(shapes, hatch).flatMap((stroke) => samples(stroke, 0.1))

/** How much hatching runs through a square, and not along its edge. */
const inkWithin = (points: readonly Point[], x: number, y: number, side: number): number =>
  points.filter((p) => p.x > x + 0.01 && p.x < x + side - 0.01 && p.y > y + 0.01 && p.y < y + side - 0.01).length

describe('an area on top', () => {
  test('keeps the hatching of what is below it out, dark or white', () => {
    const below = dark('nonzero', square(0, 0, 30))
    expect(inkWithin(inkOf([below]), 10, 10, 10)).toBeGreaterThan(500)
    expect(inkWithin(inkOf([below, white('nonzero', square(10, 10, 10))]), 10, 10, 10)).toBe(0)
    const both = lengthOf(hatchShapes([below, dark('nonzero', square(10, 10, 10))], LEVEL))
    expect(both / lengthOf(hatchShapes([below], LEVEL))).toBeCloseTo(1, 1)
  })

  test('hides nothing when it is see-through, a line, or comes first', () => {
    const [below, small] = [square(0, 0, 30), square(10, 10, 10)]
    const alone = hatchShapes([dark('nonzero', below)], LEVEL)
    expect(hatchShapes([dark('nonzero', below), sheer(small)], LEVEL).slice(0, alone.length)).toEqual(alone)
    expect(hatchShapes([dark('nonzero', below), { strokes: [small], fill: null }], LEVEL)).toEqual(alone)
    expect(hatchShapes([white('nonzero', small), dark('nonzero', below)], LEVEL)).toEqual(alone)
  })

  test('goes by its own fill rule', () => {
    const parts = [square(5, 5, 20), square(10, 10, 10)]
    const below = dark('nonzero', square(0, 0, 30))
    expect(inkWithin(inkOf([below, white('evenodd', ...parts)]), 10, 10, 10)).toBeGreaterThan(500)
    expect(inkWithin(inkOf([below, white('nonzero', ...parts)]), 10, 10, 10)).toBe(0)
    expect(inkWithin(inkOf([below, white('nonzero', parts[0], reversed(parts[1]))]), 10, 10, 10)).toBeGreaterThan(500)
  })

  test('is measured by its area where the pen draws something else', () => {
    const page: PlacedShape = { strokes: [], fill: null, cover: 'nonzero', area: [square(10, 10, 10)] }
    expect(inkWithin(inkOf([dark('nonzero', square(0, 0, 30)), page]), 10, 10, 10)).toBe(0)
    const cut: PlacedShape = { strokes: [], fill: 'nonzero', area: [square(0, 0, 9)] }
    expect(lengthOf(hatchShapes([cut], LEVEL))).toBeGreaterThan(70)
  })

  test('leaves no crumbs of the same shape below it, drawn with other corners', () => {
    const [cos, sin] = [Math.cos, Math.sin]
    const circle = (corners: number): Stroke =>
      loop(...Array.from({ length: corners }, (_, i) => [30 + 20 * cos((2 * Math.PI * i) / corners), 30 + 20 * sin((2 * Math.PI * i) / corners)] as const))
    expect(hatchShapes([dark('nonzero', circle(90)), white('nonzero', circle(77))], LEVEL)).toEqual([])
  })
})

/** Works for both rules: the number of crossings and the winding number are odd together. */
function isIn(p: Point, strokes: readonly Stroke[], rule: FillRule | null | undefined): boolean {
  const winding = windingNumber(p, strokes)
  return rule ? (rule === 'evenodd' ? winding % 2 !== 0 : winding !== 0) : false
}

const distanceToEdge = (p: Point, { strokes }: PlacedShape): number => Math.min(...strokes.map((stroke) => distanceToInk(p, stroke)))

function star(dice: Dice, radius: number): Stroke {
  const [x, y, corners] = [dice.number(35, 65), dice.number(35, 65), dice.integer(3, 14)]
  const points = Array.from({ length: corners }, (_, i): Point => {
    const reach = radius * dice.number(0.3, 1)
    return { x: x + reach * Math.cos((2 * Math.PI * i) / corners), y: y + reach * Math.sin((2 * Math.PI * i) / corners) }
  })
  return { points, closed: true, pen: 0 }
}

/** Points on the lines of zigzags. Which turns link them depends on what lies on top. */
const linesOf = (zigzags: readonly Stroke[]): readonly Point[] =>
  zigzags.flatMap(({ points }) =>
    points.flatMap((p, i) => (i % 2 === 0 ? samples({ points: [p, points[i + 1]], closed: false, pen: 0 }, 0.1) : [])),
  )

describe('random stacks', () => {
  const stackOf = (dice: Dice): readonly PlacedShape[] =>
    Array.from({ length: dice.integer(2, 6) }, () => {
      const strokes = Array.from({ length: dice.integer(1, 2) }, () => star(dice, dice.number(5, 25)))
      const rule = dice.pick<FillRule>(['nonzero', 'evenodd'])
      return dice.pick([dark(rule, ...strokes), white(rule, ...strokes), sheer(...strokes)])
    })
  const hatchOf = (dice: Dice): HatchOptions => ({ angleDeg: dice.pick([0, 45, dice.number(-180, 180)]), spacing: dice.pick([0.5, 1, 2]) })

  test('get no ink on what is hidden, neither from a line nor from a turn', () => {
    const dice = createDice(60)
    for (let round = 0; round < 80; round++) {
      const [stack, hatch] = [stackOf(dice), hatchOf(dice)]
      const isAllowed = (p: Point): boolean => {
        // From the top down: the first area that hides must be a dark one, unless something dark and sheer lies above.
        for (const shape of stack.toReversed()) {
          const { strokes, fill, cover = fill } = shape
          if (isIn(p, strokes, fill) || distanceToEdge(p, shape) < 0.01) return true
          if (isIn(p, strokes, cover)) return false
        }
        return false
      }
      expect(inkOf(stack, hatch).filter((p) => !isAllowed(p)), `round ${round}`).toEqual([])
    }
  })

  test('keep every line of each area that can be seen', () => {
    const dice = createDice(61)
    for (let round = 0; round < 60; round++) {
      const [stack, hatch] = [stackOf(dice), hatchOf(dice)]
      const strokes = hatchShapes(stack, hatch)
      stack.forEach((shape, place) => {
        const above = stack.slice(place + 1)
        const visible = linesOf(hatchShapes([shape], hatch)).filter(
          (p) => !above.some(({ strokes: edge, fill, cover = fill }) => isIn(p, edge, cover)) && stack.every((other) => distanceToEdge(p, other) > 0.45),
        )
        const lost = visible.filter((p) => strokes.every((stroke) => distanceToInk(p, stroke) > 0.002))
        expect(lost, `round ${round}, shape ${place}`).toEqual([])
      })
    }
  })
})
