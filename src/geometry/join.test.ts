import { describe, expect, test } from 'vitest'
import type { Point, Stroke } from '../core/types'
import { joinStrokes } from './join'
import { createDice, dot, inkLength, line, loop, square, timed, wander } from './testkit'
import type { Dice } from './testkit'

const GAP = 0.1
const ROUNDING = 1e-9

const backwards = (stroke: Stroke): Stroke => ({ ...stroke, points: stroke.points.toReversed() })
const apart = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y)

describe('joinStrokes', () => {
  test('links lines end to end, whichever way each was drawn', () => {
    const [a, b] = [line([0, 0], [10, 0]), line([10, 0], [10, 10])]
    const corner = line([0, 0], [10, 0], [10, 10])
    expect(joinStrokes([a, b])).toEqual([corner])
    expect(joinStrokes([a, backwards(b)])).toEqual([corner])
    expect(joinStrokes([backwards(a), b])).toEqual([backwards(corner)])
    expect(joinStrokes([backwards(a), backwards(b)])).toEqual([backwards(corner)])
  })

  test('bridges a gap of 0.1 mm and keeps both ends, but no wider gap', () => {
    const parts = (gap: number) => [line([0, 0], [10, 0]), line([10 + gap, 0], [20, 0])]
    expect(joinStrokes(parts(0.1))).toEqual([line([0, 0], [10, 0], [10.1, 0], [20, 0])])
    expect(joinStrokes(parts(0.101))).toEqual(parts(0.101))
  })

  test('follows a line cut into pieces shorter than the gap, however much it bends', () => {
    const dice = createDice(70)
    for (const step of [0.02, 0.05, 0.09, 0.15]) {
      const path = wander(dice, 400, step)
      const pieces = path.slice(1).map((to, i): Stroke => ({ points: [path[i], to], closed: false, pen: 0 }))
      const joined = joinStrokes(pieces)
      expect(joined.length, `pieces of ${step} mm`).toBeLessThanOrEqual(3)
      expect(joined.reduce((sum, stroke) => sum + inkLength(stroke), 0)).toBeCloseTo(400 * step, 6)
    }
  })

  test('counts 0.1 mm as 0.1 mm where rounding makes it a little more', () => {
    expect(1.1 - 1).toBeGreaterThan(GAP)
    expect(joinStrokes([line([0, 0], [1, 0]), line([1.1, 0], [5, 0])])).toHaveLength(1)
  })

  test('takes another gap when asked, zero included', () => {
    const parts = [line([0, 0], [10, 0]), line([10.05, 0], [20, 0]), line([20, 0], [20, 5])]
    expect(joinStrokes(parts, 0)).toEqual([parts[0], line([10.05, 0], [20, 0], [20, 5])])
    expect(joinStrokes([line([0, 0], [10, 0]), line([12, 0], [20, 0])], 2)).toHaveLength(1)
    expect(() => joinStrokes(parts, NaN)).toThrow(RangeError)
    expect(() => joinStrokes(parts, -1)).toThrow(RangeError)
  })

  test('closes a chain that returns to its start', () => {
    const sides = [line([0, 0], [10, 0]), line([5, 8], [10, 0]), line([5, 8], [0, 0])]
    expect(joinStrokes(sides)).toEqual([loop([0, 0], [10, 0], [5, 8])])
  })

  test('closes a single line that returns to its start', () => {
    expect(joinStrokes([line([0, 0], [10, 0], [5, 8], [0, 0])])).toEqual([loop([0, 0], [10, 0], [5, 8])])
    expect(joinStrokes([line([0, 0], [10, 0], [5, 8], [0.05, 0.05])])).toEqual([loop([0, 0], [10, 0], [5, 8], [0.05, 0.05])])
  })

  test('does not take a very short line for a loop', () => {
    const tick = line([0, 0], [0.04, 0.01], [0.08, 0])
    expect(joinStrokes([tick])).toEqual([tick])
  })

  test('draws a line once when it comes with its own way back', () => {
    expect(joinStrokes([line([0, 0], [10, 0]), line([10, 0], [0, 0])])).toEqual([line([0, 0], [10, 0])])
  })

  test('leaves dots and closed strokes alone, even where lines end on them', () => {
    const strokes = [dot(10, 0), square(10, 0, 5), line([0, 0], [10, 0]), dot(0, 0), line([50, 0], [60, 0])]
    const joined = joinStrokes(strokes)
    expect(joined).toHaveLength(strokes.length)
    joined.forEach((stroke, i) => expect(stroke).toBe(strokes[i]))
  })

  test('goes straight on where lines cross, in any order and direction', () => {
    const arms = [line([0, 0], [50, 50]), line([100, 0], [50, 50]), line([100, 100], [50, 50]), line([0, 100], [50, 50])]
    const dice = createDice(20)
    for (let round = 0; round < 50; round++) {
      const joined = joinStrokes(shuffled(dice, arms).map((arm) => (dice.integer(0, 1) ? arm : backwards(arm))))
      expect(joined).toHaveLength(2)
      for (const { points } of joined) expect(apart(points[0], points[2])).toBeCloseTo(Math.hypot(100, 100), 9)
    }
  })

  test('goes straight on at a T, and leaves the side branch', () => {
    const branch = line([50, 0], [50, 50])
    const joined = joinStrokes([branch, line([0, 50], [50, 50]), line([50, 50], [100, 50])])
    expect(joined).toEqual([branch, line([0, 50], [50, 50], [100, 50])])
  })

  test('judges direction by the last millimetre, not by a last step that is smaller than a pixel', () => {
    // Two lines cross at (50, 50). The last 0.1 mm of each arm is bent towards the meeting point the wrong way.
    const across = [line([0, 50], [49.93, 50.07], [50, 50]), line([100, 50], [50.07, 50.07], [50, 50])]
    const down = [line([50, 100], [49.93, 50.09], [50, 50]), line([50, 0], [49.93, 49.91], [50, 50])]
    for (const joined of [joinStrokes([...across, ...down]), joinStrokes([...down, ...across])]) {
      expect(joined).toHaveLength(2)
      for (const { points } of joined) expect(apart(points[0], points[4])).toBeCloseTo(100, 6)
    }
  })

  test('judges direction by the last millimetre, not by where the line came from long before', () => {
    const hook = line([50, 0], [40, 50], [50, 50])
    const [ahead, up] = [line([50, 50], [100, 50]), line([50, 50], [50, 100])]
    expect(joinStrokes([hook, up, ahead])).toEqual([line([50, 0], [40, 50], [50, 50], [100, 50]), up])
  })

  test('goes straight on even when a side line ends a little nearer', () => {
    const [ahead, up] = [line([50.08, 50], [100, 50]), line([50, 50], [50, 100])]
    const joined = joinStrokes([line([0, 50], [50, 50]), up, ahead])
    expect(joined).toEqual([line([0, 50], [50, 50], [50.08, 50], [100, 50]), up])
  })

  test('prefers the nearer of two lines that continue equally straight', () => {
    const [upper1, upper2] = [line([0, 0.08], [30, 0.08]), line([30, 0.08], [70, 0.08])]
    const [lower1, lower2] = [line([5, 0], [30, 0]), line([30, 0], [60, 0])]
    const joined = joinStrokes([upper1, lower1, lower2, upper2])
    expect(joined).toEqual([line([0, 0.08], [30, 0.08], [70, 0.08]), line([5, 0], [30, 0], [60, 0])])
  })

  test('settles an exact tie by drawing order, wherever on the sheet it happens', () => {
    // At a height of 4 mm the two candidates fall into different cells of the search index, the later one first.
    for (const y of [3, 4, 5]) {
      const [first, second] = [line([10, y + 1 / 16], [20, y + 1 / 16]), line([10, y - 1 / 16], [20, y - 1 / 16])]
      const joined = joinStrokes([line([0, y], [10, y]), first, second])
      expect(joined).toEqual([line([0, y], [10, y], [10, y + 1 / 16], [20, y + 1 / 16]), second])
    }
  })

  test('links two lines that end side by side, so the pen turns round without lifting', () => {
    const joined = joinStrokes([line([0, 0], [30, 0]), line([5, 0.08], [30, 0.08])])
    expect(joined).toEqual([line([0, 0], [30, 0], [30, 0.08], [5, 0.08])])
  })

  test('does not join lines of different pens', () => {
    const strokes = [line([0, 0], [10, 0]), { ...line([10, 0], [20, 0]), pen: 1 }]
    expect(joinStrokes(strokes)).toEqual(strokes)
  })

  test('returns lines it did not join as they came', () => {
    const strokes = [line([0, 0], [10, 0]), line([0, 5], [10, 5], [10, 6])]
    joinStrokes(strokes).forEach((stroke, i) => expect(stroke).toBe(strokes[i]))
  })

  test('copes with coordinates that are not numbers', () => {
    const strokes = [line([NaN, 0], [10, 0]), line([10, 0], [NaN, NaN]), line([NaN, NaN], [3, 3])]
    expect(() => joinStrokes(strokes)).not.toThrow()
  })
})

describe('joinStrokes on random drawings', () => {
  test('draws every piece exactly once and adds nothing longer than the gap', () => {
    const dice = createDice(21)
    for (let round = 0; round < 150; round++) {
      const source = brokenDrawing(dice)
      const joined = joinStrokes(source)
      const wanted = countPieces(source)
      const bridges: number[] = []
      for (const stroke of joined) {
        for (const [a, b] of piecesOf(stroke)) {
          const key = keyOf(a, b)
          const left = wanted.get(key) ?? 0
          if (left > 0) wanted.set(key, left - 1)
          else bridges.push(apart(a, b))
        }
      }
      expect([...wanted.values()].filter((left) => left > 0), `round ${round}: every piece is drawn`).toEqual([])
      expect(Math.max(0, ...bridges), `round ${round}: bridges`).toBeLessThanOrEqual(GAP + ROUNDING)
      const added = total(joined.map(inkLength)) - total(source.map(inkLength))
      expect(added).toBeCloseTo(total(bridges), 6)
    }
  })

  test('leaves no two loose ends within reach of each other', () => {
    const dice = createDice(22)
    for (let round = 0; round < 150; round++) {
      const loose = joinStrokes(brokenDrawing(dice)).flatMap(({ points, closed }, id) =>
        closed || points.length < 2 ? [] : [points[0], points[points.length - 1]].map((at) => ({ id, at })),
      )
      const missed = loose.filter((a) => loose.some((b) => a.id < b.id && apart(a.at, b.at) <= GAP - ROUNDING))
      expect(missed, `round ${round}`).toEqual([])
    }
  })

  test('puts a line that was cut into thousands of shuffled pieces back together', () => {
    const dice = createDice(23)
    const points = Array.from({ length: 20_001 }, (_, i) => ({ x: i * 0.5, y: 10 * Math.sin(i / 40) }))
    const pieces = points.slice(1).map((p, i): Stroke => ({ points: [points[i], p], closed: false, pen: 0 }))
    const mixed = shuffled(dice, pieces).map((piece) => (dice.integer(0, 1) ? piece : backwards(piece)))
    const { result, ms } = timed(() => joinStrokes(mixed))
    expect(ms).toBeLessThan(1500)
    expect(result).toHaveLength(1)
    const [stroke] = result
    expect(stroke.points[0].x < 1 ? stroke : backwards(stroke)).toEqual({ points, closed: false, pen: 0 })
  })

  test('copes with thousands of lines that meet in one point', () => {
    const count = 1200
    const rays = Array.from({ length: count }, (_, i) => {
      const angle = (2 * Math.PI * i) / count
      return line([50, 50], [50 + 40 * Math.cos(angle), 50 + 40 * Math.sin(angle)])
    })
    const { result, ms } = timed(() => joinStrokes(rays))
    expect(ms).toBeLessThan(1500)
    expect(result).toHaveLength(count / 2)
    for (const { points } of result) expect(apart(points[0], points[2])).toBeCloseTo(80, 6)
  })
})

const total = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0)

const piecesOf = ({ points, closed }: Stroke): readonly (readonly [Point, Point])[] =>
  points.flatMap((p, i) => {
    const next = points[i + 1] ?? (closed ? points[0] : undefined)
    return next ? [[p, next] as const] : []
  })

const keyOf = (a: Point, b: Point): string => [`${a.x},${a.y}`, `${b.x},${b.y}`].sort().join(' ')

function countPieces(strokes: readonly Stroke[]): Map<string, number> {
  const counts = new Map<string, number>()
  for (const [a, b] of strokes.flatMap(piecesOf)) counts.set(keyOf(a, b), (counts.get(keyOf(a, b)) ?? 0) + 1)
  return counts
}

function shuffled<T>(dice: Dice, items: readonly T[]): readonly T[] {
  return items
    .map((item) => ({ item, rank: dice.number(0, 1) }))
    .sort((a, b) => a.rank - b.rank)
    .map(({ item }) => item)
}

/** Wandering lines on a small sheet, cut up, some with a small gap at the cut, reversed at random and shuffled. */
function brokenDrawing(dice: Dice): readonly Stroke[] {
  const strokes: Stroke[] = [dot(30, 30), square(40, 40, 3)]
  for (let i = 0; i < 6; i++) {
    const points = wander(dice, 30, dice.pick([0.4, 1, 3]))
    const isRing = dice.integer(0, 2) === 0
    const path = isRing ? [...points, points[0]] : points
    for (let start = 0; start < path.length - 1; ) {
      const end = Math.min(path.length - 1, start + dice.integer(1, 8))
      const shift = dice.pick([0, 0, 0.03, 0.07])
      const [first, ...rest] = path.slice(start, end + 1)
      const piece: Stroke = { points: [{ x: first.x + shift, y: first.y }, ...rest], closed: false, pen: 0 }
      strokes.push(dice.integer(0, 1) ? piece : backwards(piece))
      start = end
    }
  }
  return shuffled(dice, strokes)
}
