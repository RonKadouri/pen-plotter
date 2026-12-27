import { describe, expect, test } from 'vitest'
import type { Stroke } from '../core/types'
import { dot, line, loop, mixedStrokes, seededRandom } from './sampleStrokes'
import { travelDistance } from './travel'
import { untangle } from './twoOpt'
import { asDrawn } from './visit'
import type { Visit } from './visit'

const asGiven = (strokes: readonly Stroke[]): readonly Visit[] => strokes.map((stroke) => ({ stroke, from: 0 }))
const travelOf = (visits: readonly Visit[]): number => travelDistance(visits.map(asDrawn))

/** Every stroke once, in an order that can be compared. */
const strokesIn = (visits: readonly Visit[]): readonly string[] =>
  visits.map(({ stroke }) => JSON.stringify(stroke)).toSorted()

describe('untangle', () => {
  test('turns a run of strokes round, and every stroke in it', () => {
    const start = dot(0, 0)
    const last = dot(50, 0)
    const visits = asGiven([start, line([40, 0], [31, 0]), line([29, 0], [21, 0]), line([19, 0], [10, 0]), last])
    expect(untangle(visits).map(asDrawn)).toEqual([
      start,
      line([10, 0], [19, 0]),
      line([21, 0], [29, 0]),
      line([31, 0], [40, 0]),
      last,
    ])
  })

  test('turns the end of the route round when nothing comes after it', () => {
    const visits = asGiven([dot(0, 0), line([1, 0], [2, 0]), line([30, 0], [3, 0])])
    expect(untangle(visits).map(asDrawn)).toEqual([dot(0, 0), line([1, 0], [2, 0]), line([3, 0], [30, 0])])
  })

  test('leaves the first visit where it is, even when starting elsewhere would be shorter', () => {
    const visits = asGiven([line([0, 0], [10, 0]), line([10, 1], [20, 1]), dot(0, 1)])
    expect(untangle(visits)[0]).toEqual(visits[0])
  })

  test('keeps the starting point of a closed stroke inside a run it turns', () => {
    const [start, left, right] = [dot(0, 0), line([15, 0], [1, 0]), line([30, 0], [40, 0])]
    const triangle = { stroke: loop([20, 0], [20, 5], [25, 5]), from: 2 }
    const visits = [...asGiven([start, right]), triangle, ...asGiven([left])]
    expect(untangle(visits)).toEqual([...asGiven([start]), { stroke: left, from: 1 }, triangle, ...asGiven([right])])
  })

  test('never makes the route longer and never loses a stroke', () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      const visits = asGiven([dot(0, 0), ...mixedStrokes(seed * 4, seededRandom(seed))])
      const improved = untangle(visits)
      expect(travelOf(improved)).toBeLessThanOrEqual(travelOf(visits))
      expect(strokesIn(improved)).toEqual(strokesIn(visits))
    }
  })

  test('leaves nothing for a second go', () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const once = untangle(asGiven([dot(0, 0), ...mixedStrokes(150, seededRandom(seed))]))
      expect(travelOf(untangle(once)), `seed ${seed}`).toBeCloseTo(travelOf(once), 5)
    }
  })

  test('stops at its work limit with a whole and shorter route', () => {
    const visits = asGiven([dot(0, 0), ...mixedStrokes(300, seededRandom(9))])
    const hurried = untangle(visits, 200)
    expect(strokesIn(hurried)).toEqual(strokesIn(visits))
    expect(travelOf(hurried)).toBeLessThan(travelOf(visits))
    expect(travelOf(hurried)).toBeGreaterThan(travelOf(untangle(visits, 400)))
  })
})
