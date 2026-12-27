import { describe, expect, test } from 'vitest'
import { simplify } from './simplify'
import { at, circle, largestGap, noiseSource } from './test-pictures'

describe('simplify', () => {
  test('leaves two points of a straight line', () => {
    const line = Array.from({ length: 50 }, (_, i) => at(i, i / 2))
    expect(simplify(line, 0.05, false)).toEqual([line[0], line[49]])
  })

  test('stays within the tolerance of a rough line and keeps its ends', () => {
    const noise = noiseSource(3)
    const line = Array.from({ length: 400 }, (_, i) => at(i / 3, 20 * Math.sin(i / 30) + 0.2 * noise()))
    const simple = simplify(line, 0.15, false)
    expect(simple.length).toBeLessThan(200)
    expect(simple[0]).toBe(line[0])
    expect(simple[simple.length - 1]).toBe(line[399])
    expect(largestGap([line], [simple])).toBeLessThanOrEqual(0.15 + 1e-9)
  })

  test('keeps a closed line closed without repeating its start', () => {
    const ring = circle(at(0, 0), 20, 300)
    const simple = simplify(ring, 0.05, true)
    expect(simple.length).toBeLessThan(80)
    expect(simple[0]).not.toEqual(simple[simple.length - 1])
    expect(largestGap([[...ring, ring[0]]], [[...simple, simple[0]]])).toBeLessThanOrEqual(0.05 + 1e-9)
  })

  test('keeps only the corners of a closed line, wherever it starts', () => {
    const square = [at(5, 0), at(10, 0), at(10, 5), at(10, 10), at(0, 10), at(0, 3), at(0, 0), at(2, 0)]
    const corners = [at(10, 10), at(0, 10), at(0, 0), at(10, 0)]
    for (let start = 0; start < square.length; start++) {
      const simple = simplify([...square.slice(start), ...square.slice(0, start)], 0.1, true)
      expect(simple).toHaveLength(4)
      expect(simple).toEqual(expect.arrayContaining(corners))
    }
  })

  test('handles a line that returns to its start', () => {
    const there = Array.from({ length: 20 }, (_, i) => at(i, 0))
    expect(simplify([...there, ...there.toReversed()], 0.1, false)).toEqual([at(0, 0), at(19, 0), at(0, 0)])
  })

  test.each([0, 1, 2])('returns %i points as they are', (count) => {
    const points = [at(1, 1), at(2, 5)].slice(0, count)
    expect(simplify(points, 1, false)).toEqual(points)
    expect(simplify(points, 1, true)).toEqual(points)
  })

  test('does not run out of stack on a very long line', () => {
    const steps = Array.from({ length: 200_000 }, (_, i) => at(i, (i * i) / 1e6))
    expect(simplify(steps, 0.001, false).length).toBeGreaterThan(100)
  })
})
