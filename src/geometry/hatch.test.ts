import { describe, expect, test } from 'vitest'
import type { FillRule, HatchOptions, Point, Stroke } from '../core/types'
import { hatchShapes } from './hatch'
import type { PlacedShape } from './shapes'
import { createDice, distanceToInk, dot, inkLength, line, loop, samples, square, timed, windingNumber } from './testkit'
import type { Dice } from './testkit'

const filled = (fill: FillRule | null, ...strokes: readonly Stroke[]): PlacedShape => ({ strokes, fill })
const LEVEL: HatchOptions = { angleDeg: 0, spacing: 1 }
/** Lines may lie this far, mm, from where they are due: a tenth of the finest step in the file, and some rounding. */
const HAIR = 0.001 + 1e-9

const reversed = (stroke: Stroke): Stroke => ({ ...stroke, points: stroke.points.toReversed() })

const circle = (x: number, y: number, radius: number, corners = 90): Stroke => {
  const angles = Array.from({ length: corners }, (_, i) => (2 * Math.PI * i) / corners)
  return loop(...angles.map((angle) => [x + radius * Math.cos(angle), y + radius * Math.sin(angle)] as const))
}

/** The lines of a zigzag without its turns: every odd piece. */
const rowsOf = ({ points }: Stroke): readonly (readonly [Point, Point])[] =>
  points.flatMap((p, i) => (i % 2 === 0 ? [[p, points[i + 1]] as const] : []))

/** The pieces between them. */
const turnsOf = (points: readonly Point[]): readonly (readonly [Point, Point])[] =>
  points.flatMap((p, i) => (i % 2 === 1 && i + 1 < points.length ? [[p, points[i + 1]] as const] : []))

const apart = (a: Point, b: Point): number => Math.hypot(b.x - a.x, b.y - a.y)

/** True when every line runs against the one before it, as the pen turns round at the side where it arrived. */
const runsBackAndForth = (zigzag: Stroke): boolean =>
  rowsOf(zigzag).every(([a, b], i, rows) => {
    if (i === 0) return true
    const [c, d] = rows[i - 1]
    return (b.x - a.x) * (d.x - c.x) + (b.y - a.y) * (d.y - c.y) < 0
  })

/** True for a turn of more than two spacings that is not hidden by the ink of the outline. */
function isExposed([a, b]: readonly [Point, Point], shape: PlacedShape, spacing: number): boolean {
  const length = apart(a, b)
  if (length <= 2 * spacing) return false
  // The code looks at eighths of a turn, so in between it can stray by a sixteenth of its length more.
  const reach = 0.2 + length / 16
  const along = samples({ points: [a, b], closed: false, pen: 0 }, length / 40)
  return along.some((p) => distanceToOutline(p, shape) > reach)
}

describe('hatchShapes', () => {
  test('fills a square with one zigzag, starting one spacing in from the edge', () => {
    const [zigzag, ...others] = hatchShapes([filled('nonzero', square(20, 30, 10))], LEVEL)
    expect(others).toEqual([])
    expect(zigzag).toMatchObject({ closed: false, pen: 0 })
    const rows = rowsOf(zigzag)
    expect(rows).toHaveLength(9)
    rows.forEach(([start, end], i) => {
      expect(start.y).toBeCloseTo(31 + i, 2)
      expect(end.y).toBe(start.y)
      expect(Math.min(start.x, end.x)).toBeCloseTo(20, 2)
      expect(Math.max(start.x, end.x)).toBeCloseTo(30, 2)
      if (i > 0) expect(start.x, 'starts on the side where the line before stopped').toBeCloseTo(rows[i - 1][1].x, 9)
    })
  })

  test('turns the lines counter-clockwise from the x axis', () => {
    for (const angleDeg of [30, 90, 135, -20]) {
      const [{ points }] = hatchShapes([filled('nonzero', circle(50, 50, 10))], { angleDeg, spacing: 1 })
      const [a, b] = [points[8], points[9]]
      const along = Math.cos((angleDeg * Math.PI) / 180) * (b.y - a.y) - Math.sin((angleDeg * Math.PI) / 180) * (b.x - a.x)
      expect(along, `${angleDeg} degrees`).toBeCloseTo(0, 9)
      expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeGreaterThan(5)
    }
  })

  test('skips shapes without a fill, without an area, or lower than one line', () => {
    const shapes = [
      filled(null, square(0, 0, 10)),
      filled('nonzero', line([0, 0], [50, 50]), dot(5, 5)),
      filled('evenodd', loop([0, 0], [20, 0], [40, 0])),
      filled('nonzero', loop([0, 0], [20, 0], [20, 0.9], [0, 0.9])),
      filled('nonzero'),
    ]
    expect(hatchShapes(shapes, LEVEL)).toEqual([])
  })

  test('closes an open outline for filling', () => {
    const corners = [[0, 0], [30, 0], [15, 20]] as const
    expect(hatchShapes([filled('nonzero', line(...corners))], LEVEL)).toEqual(
      hatchShapes([filled('nonzero', loop(...corners))], LEVEL),
    )
  })

  test('measures the first line from the filled part, not from a loose line beside it', () => {
    const strokes = hatchShapes([filled('nonzero', line([0, 9.5], [5, 9.5]), square(10, 10, 10), dot(3, 9.2))], LEVEL)
    expect(strokes).toHaveLength(1)
    expect(strokes[0].points[0].y).toBeCloseTo(11, 2)
  })

  test('leaves a hole empty under either rule, and fills an overlap only when the rule says so', () => {
    const [outer, inner] = [square(0, 0, 30), square(10, 10, 10)]
    const middle = { x: 15, y: 15 }
    const distanceTo = (shape: PlacedShape): number =>
      Math.min(...hatchShapes([shape], LEVEL).map((stroke) => distanceToInk(middle, stroke)))
    expect(distanceTo(filled('evenodd', outer, inner))).toBeGreaterThan(4.9)
    expect(distanceTo(filled('nonzero', outer, reversed(inner)))).toBeGreaterThan(4.9)
    expect(distanceTo(filled('nonzero', outer, inner))).toBeLessThan(0.51)
  })

  test('draws a circle of any size that fits the bed without lifting the pen', () => {
    for (const radius of [2, 10, 45, 82]) {
      for (const spacing of [0.4, 1, 2]) {
        const strokes = hatchShapes([filled('nonzero', circle(90, 82, radius, 200))], { angleDeg: 45, spacing })
        expect(strokes, `radius ${radius}, every ${spacing} mm`).toHaveLength(1)
      }
    }
  })

  test('goes round a hole with few lifts, although the outline bulges into every turn there', () => {
    const ring = filled('evenodd', circle(50, 50, 30, 200), circle(50, 50, 10, 100))
    for (const angleDeg of [0, 17, 45]) {
      expect(hatchShapes([ring], { angleDeg, spacing: 0.4 }).length).toBeLessThanOrEqual(4)
    }
  })

  test('does not cut across a notch', () => {
    const fork = loop([0, 0], [30, 0], [30, 20], [20, 20], [20, 5], [10, 5], [10, 20], [0, 20])
    const strokes = hatchShapes([filled('nonzero', fork)], LEVEL)
    const inNotch = strokes.flatMap((stroke) => samples(stroke, 0.1)).filter(({ x, y }) => x > 10 && x < 20 && y > 5)
    expect(inNotch).toEqual([])
    expect(strokes).toHaveLength(2)
  })

  test('runs straight through squares that touch, as in a QR code', () => {
    for (const rule of ['nonzero', 'evenodd'] as const) {
      const strokes = hatchShapes([filled(rule, square(0, 0, 5), square(5, 0, 5), reversed(square(10, 0, 5)))], LEVEL)
      expect(strokes).toHaveLength(1)
      for (const [start, end] of rowsOf(strokes[0])) expect(Math.abs(end.x - start.x)).toBeCloseTo(15, 2)
    }
  })

  test('keeps the zigzag whole in artwork drawn on a grid, where ledges lie exactly on a row', () => {
    const half = [[4, 0], [8, 0], [8, 4], [12, 4], [12, 8], [8, 8]] as const
    const cross = loop(...half, ...half.map(([x, y]) => [12 - x, 12 - y] as const))
    for (const angleDeg of [0, 90]) {
      // One zigzag for each arm that points across the rows, and one for the middle.
      expect(hatchShapes([filled('nonzero', cross)], { angleDeg, spacing: 0.5 })).toHaveLength(3)
    }
  })

  test('counts a corner that lies exactly on a row once', () => {
    // A square of the same height tells where the third row of the diamond will lie.
    const [, , [{ y: onRow }]] = rowsOf(hatchShapes([filled('nonzero', square(0, 0, 6))], LEVEL)[0])
    const diamond = loop([5, 0], [10, onRow], [5, 6], [0, onRow])
    for (const rule of ['nonzero', 'evenodd'] as const) {
      const widths = hatchShapes([filled(rule, diamond)], LEVEL).flatMap(rowsOf).map(([a, b]) => Math.abs(b.x - a.x))
      expect(widths, rule).toHaveLength(5)
      expect(widths[2], rule).toBeCloseTo(10, 2)
    }
  })

  test('turns past a jagged edge too, where no ink hides the turn, as long as it is short', () => {
    // The right side leans out by one spacing per row, with a tooth between every two rows.
    const teeth = Array.from({ length: 8 }, (_, i) => [[22 + i, i + 0.5], [21 + i, i + 1]] as const).flat()
    expect(hatchShapes([filled('nonzero', loop([0, 0], [20, 0], ...teeth, [0, 8]))], LEVEL)).toHaveLength(1)
  })

  test('keeps turns short', () => {
    const wedge = loop([0, 0], [100, 0], [100, 8])
    const strokes = hatchShapes([filled('nonzero', wedge)], { angleDeg: 0, spacing: 0.4 })
    for (const [a, b] of strokes.flatMap(({ points }) => turnsOf(points))) {
      expect(Math.abs(b.x - a.x)).toBeLessThanOrEqual(4)
    }
    expect(strokes.length).toBeLessThanOrEqual(10)
  })

  test('does not turn across open paper from one side of a shape to the other', () => {
    // The band between the two holes is some eight lines wide: short enough for a turn, but not hidden by any outline.
    const plate = filled('evenodd', circle(25, 25, 20, 48), circle(28, 23, 9, 36), circle(13, 28, 2.5, 24))
    const strokes = hatchShapes([plate], { angleDeg: 20, spacing: 1 })
    expect(strokes.flatMap(({ points }) => turnsOf(points)).filter((turn) => isExposed(turn, plate, 1))).toEqual([])
    expect(strokes.length).toBeLessThanOrEqual(6)
  })

  test('lets each line go on to the nearest one, not to the first that will do', () => {
    // A slit splits the shape just below a row. In one of the two shapes the zigzag stands on its right by then,
    // from where a turn below the tip of the slit reaches the left part as well.
    for (const tip of [2.9, 3.9]) {
      const split = filled('nonzero', loop([0, 0], [6, 0], [6, 8], [4.6, 8], [4.5, tip], [4.4, 8], [0, 8]))
      const strokes = hatchShapes([split], LEVEL)
      for (const [a, b] of strokes.flatMap(({ points }) => turnsOf(points))) expect(apart(a, b)).toBeLessThan(1.1)
      expect(strokes).toHaveLength(2)
    }
  })

  test('shows parallel lines in a narrow band, not a sawtooth', () => {
    const band = filled('evenodd', circle(14, 14, 12), circle(16, 14, 9))
    const strokes = hatchShapes([band], { angleDeg: 45, spacing: 1.2 })
    for (const stroke of strokes) expect(runsBackAndForth(stroke)).toBe(true)
    expect(strokes.length).toBeLessThanOrEqual(5)
  })

  test('makes no specks that cleaning would only have to remove again', () => {
    // The first row touches the triangle just below its tip, where it is less than 0.1 mm wide.
    const [tower, tip] = [square(0, 0, 5), loop([10, 0], [30, 0], [20, 1.005])]
    expect(hatchShapes([filled('nonzero', tower, tip)], LEVEL)).toEqual(hatchShapes([filled('nonzero', tower)], LEVEL))
  })

  test('does not double the far edge when it lies a hair past the last line', () => {
    const rows = (height: number): number => {
      const shape = filled('nonzero', loop([0, 0], [20, 0], [20, height], [0, height]))
      return hatchShapes([shape], LEVEL).flatMap(rowsOf).length
    }
    expect([5, 5.000001, 5.1, 5.2, 5.9].map(rows)).toEqual([4, 4, 4, 5, 5])
  })

  test('refuses settings that would never finish', () => {
    const shapes = [filled('nonzero', square(0, 0, 10))]
    for (const spacing of [0, -1, NaN, 1e-9, Infinity]) {
      expect(() => hatchShapes(shapes, { angleDeg: 0, spacing }), `spacing ${spacing}`).toThrow(RangeError)
    }
    for (const angleDeg of [NaN, Infinity]) {
      expect(() => hatchShapes(shapes, { angleDeg, spacing: 1 }), `angle ${angleDeg}`).toThrow(RangeError)
    }
    for (const side of [200_000, 1e9]) {
      expect(() => hatchShapes([filled('nonzero', square(0, 0, side))], LEVEL), `${side} mm`).toThrow(RangeError)
    }
  })

  test('does not change its input', () => {
    const shapes = [filled('evenodd', square(0, 0, 10), square(2, 2, 4))]
    const before = structuredClone(shapes)
    hatchShapes(shapes, { angleDeg: 33, spacing: 0.5 })
    expect(shapes).toEqual(before)
  })
})

describe('hatchShapes on random shapes', () => {
  test('never leaves the shape, neither on a line nor in a turn', () => {
    const dice = createDice(40)
    for (let round = 0; round < 120; round++) {
      const { shape, hatch } = randomShape(dice)
      const outside = hatchShapes([shape], hatch)
        .flatMap((stroke) => samples(stroke, 0.25))
        .filter((p) => !isFilled(p, shape) && distanceToOutline(p, shape) > 1e-6)
      expect(outside, `round ${round}`).toEqual([])
    }
  })

  test('hides every long turn under the outline', () => {
    const dice = createDice(44)
    for (let round = 0; round < 300; round++) {
      const { shape, hatch } = randomShape(dice)
      const turns = hatchShapes([shape], hatch).flatMap(({ points }) => turnsOf(points))
      expect(turns.filter((turn) => isExposed(turn, shape, hatch.spacing)), `round ${round}`).toEqual([])
    }
  })

  test('draws every stretch of every row, one spacing apart, exactly once', () => {
    const dice = createDice(41)
    const step = 0.2
    for (let round = 0; round < 25; round++) {
      const { shape, hatch } = randomShape(dice)
      const strokes = hatchShapes([shape], hatch)
      const { toFrame, toPaper } = frameOf(hatch.angleDeg)
      const outline = shape.strokes.flatMap(({ points }) => points.map(toFrame))
      const [low, high] = [Math.min(...outline.map(({ y }) => y)), Math.max(...outline.map(({ y }) => y))]
      const [left, right] = [Math.min(...outline.map(({ x }) => x)), Math.max(...outline.map(({ x }) => x))]

      let expected = 0
      for (let y = low + hatch.spacing; y < high - hatch.spacing / 4; y += hatch.spacing) {
        for (let x = left; x < right; x += step) {
          const p = toPaper({ x, y })
          if (!isFilled(p, shape)) continue
          expected += step
          const isDrawn = distanceToOutline(p, shape) < 0.25 || strokes.some((stroke) => distanceToInk(p, stroke) <= HAIR)
          expect(isDrawn, `round ${round}: ${p.x}, ${p.y}`).toBe(true)
        }
      }
      const drawn = total(strokes.flatMap(rowsOf).map(([a, b]) => Math.hypot(b.x - a.x, b.y - a.y)))
      // Line ends may be pulled in by 0.2 mm, and the last row may lie closer to the edge than checked above.
      expect(drawn, `round ${round}: length`).toBeLessThan(expected * 1.02 + (right - left) + 1)
      expect(drawn, `round ${round}: length`).toBeGreaterThan(expected * 0.9 - 1)
    }
  })

  test('only draws rows, back and forth, and turns between neighbouring rows', () => {
    const dice = createDice(42)
    for (let round = 0; round < 80; round++) {
      const { shape, hatch } = randomShape(dice)
      const { toFrame } = frameOf(hatch.angleDeg)
      const low = Math.min(...shape.strokes.flatMap(({ points }) => points.map((p) => toFrame(p).y)))
      for (const zigzag of hatchShapes([shape], hatch)) {
        expect(runsBackAndForth(zigzag), `round ${round}`).toBe(true)
        const rows = zigzag.points.map((p) => (toFrame(p).y - low) / hatch.spacing)
        rows.forEach((row, i) => {
          expect(Math.abs(row - Math.round(row)) * hatch.spacing, `round ${round}`).toBeLessThanOrEqual(HAIR)
          expect(Math.round(row)).toBe(Math.round(rows[0]) + Math.floor(i / 2))
        })
        expect(Math.round(rows[0])).toBeGreaterThanOrEqual(1)
      }
    }
  })

  test('hatches a silhouette with thousands of ragged islands quickly', () => {
    const dice = createDice(43)
    const island = (x: number, y: number): Stroke => {
      const points = Array.from({ length: 16 }, (_, i): Point => {
        const angle = (2 * Math.PI * i) / 16
        const reach = dice.number(0.4, 0.75)
        return { x: x + reach * Math.cos(angle), y: y + reach * Math.sin(angle) }
      })
      return { points, closed: true, pen: 0 }
    }
    const islands = Array.from({ length: 10_000 }, (_, i) => island(2 + (i % 100) * 1.7, 2 + Math.floor(i / 100) * 1.6))
    const shape = filled('evenodd', square(0, 0, 175), ...islands)
    const { result, ms } = timed(() => hatchShapes([shape], { angleDeg: 45, spacing: 0.4 }))
    expect(ms).toBeLessThan(2000)
    expect(total(result.map(inkLength))).toBeGreaterThan(20_000)
  })

  test('is not slowed down by rows that cross thousands of narrow parts', () => {
    // Each row crosses 10,000 teeth. Comparing all of them with all of the row before would take many seconds.
    const teeth = Array.from({ length: 10_000 }, (_, i) => [[2 * i, 0.5], [2 * i + 1, 4.5]] as const).flat()
    const comb = filled('nonzero', loop([0, 0], ...teeth, [20_000, 0]))
    const { result, ms } = timed(() => hatchShapes([comb], LEVEL))
    expect(ms).toBeLessThan(2000)
    expect(result).toHaveLength(10_000)
  })
})

const total = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0)

interface RandomShape {
  readonly shape: PlacedShape
  readonly hatch: HatchOptions
}

/** Ragged stars with holes, and scribbles that cross themselves: concave corners and overlaps of every kind. */
function randomShape(dice: Dice): RandomShape {
  const isStar = dice.integer(0, 2) > 0
  const strokes = isStar ? ragged(dice) : [{ points: scribble(dice), closed: dice.integer(0, 1) === 1, pen: 0 }]
  return {
    shape: filled(dice.pick(['nonzero', 'evenodd']), ...strokes),
    hatch: { angleDeg: dice.pick([0, 45, 90, dice.number(-180, 180)]), spacing: dice.pick([0.4, 1, 2.3]) },
  }
}

/** Half of the corners lie on whole millimetres, so that some fall exactly on a row or on each other. */
const scribble = (dice: Dice): readonly Point[] =>
  Array.from({ length: dice.integer(3, 9) }, () => {
    const onGrid = { x: dice.integer(40, 60), y: dice.integer(40, 60) }
    return dice.pick([dice.point(40, 60), onGrid])
  })

function ragged(dice: Dice): readonly Stroke[] {
  const corners = dice.integer(4, 40)
  const star = (radius: number): Stroke => {
    const points = Array.from({ length: corners }, (_, i): Point => {
      const angle = (2 * Math.PI * i) / corners
      const reach = radius * dice.number(0.4, 1)
      return { x: 50 + reach * Math.cos(angle), y: 50 + reach * Math.sin(angle) }
    })
    return { points, closed: true, pen: 0 }
  }
  const hole = star(5)
  return dice.pick([[star(12)], [star(12), hole], [star(12), reversed(hole)]])
}

/** Works for both rules: the number of crossings and the winding number are odd together. */
function isFilled(p: Point, { strokes, fill }: PlacedShape): boolean {
  const winding = windingNumber(p, strokes)
  return fill === 'evenodd' ? winding % 2 !== 0 : winding !== 0
}

const distanceToOutline = (p: Point, { strokes }: PlacedShape): number =>
  Math.min(...strokes.map((stroke) => distanceToInk(p, { ...stroke, closed: true })))

function frameOf(angleDeg: number): { toFrame: (p: Point) => Point; toPaper: (p: Point) => Point } {
  const [cos, sin] = [Math.cos((angleDeg * Math.PI) / 180), Math.sin((angleDeg * Math.PI) / 180)]
  return {
    toFrame: ({ x, y }) => ({ x: x * cos + y * sin, y: y * cos - x * sin }),
    toPaper: ({ x, y }) => ({ x: x * cos - y * sin, y: x * sin + y * cos }),
  }
}
