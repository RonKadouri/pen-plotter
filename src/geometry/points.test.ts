import { describe, expect, test } from 'vitest'
import { boundsOf, distanceToSegment, makeStroke, strokeLength } from './points'
import { line, loop, square } from './testkit'

const [A, B] = line([0, 0], [10, 0]).points

describe('distanceToSegment', () => {
  test('is measured straight across beside the segment', () => {
    expect(distanceToSegment({ x: 4, y: 3 }, A, B)).toBeCloseTo(3, 12)
  })

  test('is measured to the nearest end beyond the segment, not to the endless line', () => {
    expect(distanceToSegment({ x: 13, y: 4 }, A, B)).toBeCloseTo(5, 12)
    expect(distanceToSegment({ x: -3, y: -4 }, A, B)).toBeCloseTo(5, 12)
  })

  test('copes with a segment of no length', () => {
    expect(distanceToSegment({ x: 3, y: 4 }, A, A)).toBeCloseTo(5, 12)
  })
})

describe('strokeLength', () => {
  test('counts the way back of a closed stroke', () => {
    expect(strokeLength(line([0, 0], [3, 4], [3, 10]))).toBeCloseTo(11, 12)
    expect(strokeLength(square(0, 0, 10))).toBeCloseTo(40, 12)
  })

  test('is zero for a dot and for an empty stroke, open or closed', () => {
    expect(strokeLength(line([5, 5]))).toBe(0)
    expect(strokeLength(line())).toBe(0)
    expect(strokeLength(loop())).toBe(0)
  })
})

describe('boundsOf', () => {
  test('is the box around the points', () => {
    expect(boundsOf(line([3, 8], [-1, 9], [2, 4]).points)).toEqual({ minX: -1, minY: 4, maxX: 3, maxY: 9 })
  })

  test('leaves out points that are not numbers', () => {
    const points = line([1, 2], [NaN, 50], [50, Infinity], [3, 4]).points
    expect(boundsOf(points)).toEqual({ minX: 1, minY: 2, maxX: 3, maxY: 4 })
  })

  test('is null when nothing is left', () => {
    expect(boundsOf([])).toBeNull()
    expect(boundsOf(line([NaN, 1]).points)).toBeNull()
  })
})

describe('makeStroke', () => {
  test('drops points that repeat the one before, but no real step', () => {
    const { points } = line([0, 0], [0, 0], [1e-9, 0], [0.001, 0], [5, 0], [5, 0])
    expect(makeStroke(points, false, 0)).toEqual(line([0, 0], [0.001, 0], [5, 0]))
  })

  test('does not repeat the first point of a closed stroke at its end', () => {
    const { points } = line([0, 0], [10, 0], [10, 10], [0, 0])
    expect(makeStroke(points, true, 0)).toEqual(loop([0, 0], [10, 0], [10, 10]))
    expect(makeStroke(points, false, 0)).toEqual(line([0, 0], [10, 0], [10, 10], [0, 0]))
  })

  test('opens a loop that encloses nothing, because its way back only retraces the line', () => {
    expect(makeStroke(line([0, 0], [10, 0]).points, true, 0)).toEqual(line([0, 0], [10, 0]))
    expect(makeStroke(line([5, 5]).points, true, 0)).toEqual(line([5, 5]))
  })
})
