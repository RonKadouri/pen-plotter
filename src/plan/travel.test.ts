import { describe, expect, test } from 'vitest'
import { dot, line, loop } from './sampleStrokes'
import { travelDistance } from './travel'

describe('travelDistance', () => {
  test('is zero when there is nothing to draw', () => {
    expect(travelDistance([])).toBe(0)
  })

  test('counts the way to the first stroke and the ways between strokes, not the drawing itself', () => {
    const strokes = [line([3, 4], [3, 100]), line([3, 110], [50, 110]), line([50, 98], [0, 0])]
    expect(travelDistance(strokes)).toBeCloseTo(5 + 10 + 12, 9)
  })

  test('starts from the given point', () => {
    expect(travelDistance([line([10, 10], [20, 10])], { x: 10, y: 7 })).toBeCloseTo(3, 9)
  })

  test('leaves a closed stroke from the point where it began', () => {
    const square = loop([0, 0], [10, 0], [10, 10], [0, 10])
    expect(travelDistance([square, line([0, 2], [0, 5])])).toBeCloseTo(2, 9)
  })

  test('leaves a dot from where it was drawn', () => {
    expect(travelDistance([dot(6, 8), dot(6, 9)])).toBeCloseTo(11, 9)
  })
})

describe('strokes that cannot be drawn', () => {
  const good = line([0, 0], [10, 0])

  test.each([
    ['no points', { points: [], closed: false, pen: 0 }],
    ['a coordinate that is not a number', line([NaN, 5], [5, 5])],
    ['an endless coordinate', line([5, 5], [5, Infinity])],
    ['a coordinate beyond any paper', loop([5, 5], [6, 5], [6, -1e200])],
  ])('are refused by name: %s', (_name, bad) => {
    expect(() => travelDistance([good, bad])).toThrow(/^Stroke 2 /)
  })

  test('are refused when the pen would start nowhere', () => {
    expect(() => travelDistance([good], { x: NaN, y: 0 })).toThrow(RangeError)
  })
})
