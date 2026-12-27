import { describe, expect, test } from 'vitest'
import type { Point } from '../../core/types'
import { distanceToLine, fitLine, meetingPoint, stretchFitter } from './straight'
import { at, circle, distance, noiseSource } from './test-pictures'

const pointsAlong = (from: Point, degrees: number, count: number, jitter = 0): readonly Point[] => {
  const noise = noiseSource(count)
  const angle = (degrees * Math.PI) / 180
  return Array.from({ length: count }, (_, i) =>
    at(from.x + i * Math.cos(angle) + jitter * noise(), from.y + i * Math.sin(angle) + jitter * noise()),
  )
}

describe('fitLine', () => {
  test.each([0, 30, 90, 135, 180, 270])('finds a line at %i degrees, pointing the way the points run', (degrees) => {
    const { direction } = fitLine(pointsAlong(at(3, 4), degrees, 8))
    expect(direction.x).toBeCloseTo(Math.cos((degrees * Math.PI) / 180), 9)
    expect(direction.y).toBeCloseTo(Math.sin((degrees * Math.PI) / 180), 9)
  })

  test('averages out jitter', () => {
    const line = fitLine(pointsAlong(at(0, 0), 20, 30, 0.3))
    expect(distanceToLine(at(0, 0), line)).toBeLessThan(0.2)
    expect(distanceToLine(at(0, 10), line)).toBeCloseTo(10 * Math.cos((20 * Math.PI) / 180), 0)
  })
})

describe('stretchFitter', () => {
  const ring = circle(at(1900, 1900), 30, 90)
  const everyPoint = (): boolean => true

  const expectSameLine = (line: ReturnType<typeof fitLine> | null, points: readonly Point[]): void => {
    const expected = fitLine(points)
    expect(line?.through.x).toBeCloseTo(expected.through.x, 6)
    expect(line?.through.y).toBeCloseTo(expected.through.y, 6)
    expect(line?.direction.x).toBeCloseTo(expected.direction.x, 6)
    expect(line?.direction.y).toBeCloseTo(expected.direction.y, 6)
  }

  test('gives the same line as fitting the stretch on its own', () => {
    const fit = stretchFitter(ring, everyPoint, 2, false)
    expectSameLine(fit(10, 24), ring.slice(10, 25))
    expectSameLine(fit(70, 89), ring.slice(70))
  })

  test('runs on across the seam of a closed line, in both directions', () => {
    const fit = stretchFitter(ring, everyPoint, 2, true)
    expectSameLine(fit(-6, 5), [...ring.slice(-6), ...ring.slice(0, 6)])
    expectSameLine(fit(84, 95), [...ring.slice(-6), ...ring.slice(0, 6)])
  })

  test('stops at the ends of an open line', () => {
    expectSameLine(stretchFitter(ring, everyPoint, 2, false)(-50, 7), ring.slice(0, 8))
    expect(stretchFitter(ring, everyPoint, 2, false)(-9, -3)).toBeNull()
  })

  test('leaves out points that do not count, and gives up when too few do', () => {
    const points = pointsAlong(at(0, 0), 0, 12).map((point, i) => (i % 3 === 0 ? at(point.x, 50) : point))
    const fit = stretchFitter(points, (i) => i % 3 !== 0, 4, false)
    expect(fit(0, 11)?.direction.y).toBeCloseTo(0, 9)
    expect(fit(0, 4)).toBeNull()
  })

  test('has nothing to say about no points at all', () => {
    expect(stretchFitter([], everyPoint, 2, true)(0, 5)).toBeNull()
  })
})

describe('meetingPoint', () => {
  const near = at(10, 10)

  test('is where two lines cross', () => {
    const lines = [fitLine([at(0, 12), at(5, 12)]), fitLine([at(11, 0), at(11, 5)])]
    expect(distance(meetingPoint(lines, near), at(11, 12))).toBeLessThan(0.05)
  })

  test('is the best compromise between three', () => {
    const lines = [at(0, 9), at(0, 11)].map((start) => fitLine([start, at(5, start.y)]))
    const { x, y } = meetingPoint([...lines, fitLine([at(14, 0), at(14, 5)])], near)
    expect(x).toBeCloseTo(14, 1)
    expect(y).toBeCloseTo(10, 1)
  })

  test('stays close by when the lines are parallel or missing', () => {
    const parallel = [at(0, 9), at(0, 9.5)].map((start) => fitLine([start, at(5, start.y)]))
    expect(distance(meetingPoint(parallel, near), near)).toBeLessThan(1)
    expect(meetingPoint([], near)).toEqual(near)
  })
})
