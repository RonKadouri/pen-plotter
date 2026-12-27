import { describe, expect, test } from 'vitest'
import type { Point } from '../../core/types'
import type { EdgePoint } from './stairs'
import { smoothStairs } from './stairs'
import { at, circle, distance } from './test-pictures'

const SLACK = 0.5

const loose = (points: readonly Point[]): readonly EdgePoint[] => points.map((point) => ({ ...point, slack: SLACK }))

/** The sum of all changes of direction, in full turns. Exactly 1 for a closed line without a wobble. */
function turnsOf(contour: readonly Point[]): number {
  const headings = contour.map((point, i) => {
    const next = contour[(i + 1) % contour.length]
    return Math.atan2(next.y - point.y, next.x - point.x)
  })
  const turned = headings.map((heading, i) => {
    const change = Math.abs(heading - headings[(i + 1) % headings.length])
    return Math.min(change, 2 * Math.PI - change)
  })
  return turned.reduce((sum, change) => sum + change, 0) / (2 * Math.PI)
}

/** A circle whose points sit on whole pixels, no two in a row on the same. */
const steppedCircle = (radius: number): readonly Point[] =>
  circle(at(0, 0), radius, Math.round(6 * radius))
    .map(({ x, y }) => at(Math.round(x), Math.round(y)))
    .filter((point, i, all) => distance(point, all[(i + 1) % all.length]) > 0)

describe('smoothStairs', () => {
  test.each([8, 20, 60])('takes the stairs out of a circle of radius %f without shrinking it', (radius) => {
    const stepped = steppedCircle(radius)
    const smooth = smoothStairs(loose(stepped))
    expect(turnsOf(stepped)).toBeGreaterThan(2)
    expect(turnsOf(smooth)).toBeLessThan(1.35)
    const radii = smooth.map((point) => distance(point, at(0, 0)))
    expect(Math.abs(radii.reduce((sum, value) => sum + value, 0) / radii.length - radius)).toBeLessThan(0.1)
  })

  test('moves no point farther than its slack', () => {
    const stepped = loose(steppedCircle(15)).map((point, i) => ({ ...point, slack: i % 3 === 0 ? 0 : 0.2 }))
    smoothStairs(stepped).forEach((point, i) => {
      expect(distance(point, stepped[i])).toBeLessThanOrEqual(stepped[i].slack + 1e-9)
    })
  })

  test('keeps an edge straight all the way to a corner that is known exactly', () => {
    const side = (from: Point, to: Point): readonly Point[] =>
      Array.from({ length: 20 }, (_, i) => at(from.x + ((to.x - from.x) * i) / 20, from.y + ((to.y - from.y) * i) / 20))
    const corners = [at(0, 0), at(20, 0), at(20, 20), at(0, 20)]
    const square = corners.flatMap((corner, i) => side(corner, corners[(i + 1) % 4]))
    const contour = square.map((point, i) => ({ ...point, slack: i % 20 === 0 ? 0 : SLACK }))
    smoothStairs(contour).forEach((point, i) => expect(distance(point, square[i])).toBeLessThan(1e-9))
  })

  test('hands back a line without slack as it is', () => {
    const exact = steppedCircle(15).map((point) => ({ ...point, slack: 0 }))
    expect(smoothStairs(exact)).toBe(exact)
  })

  test('does not wear away a speck', () => {
    const speck = loose([at(0.5, 0), at(0, 0.5), at(-0.5, 0), at(0, -0.5)])
    expect(smoothStairs(speck)).toEqual(speck)
  })
})
