import { describe, expect, test } from 'vitest'
import type { Point } from '../../core/types'
import { cornerMisfit } from './bend'
import { fitLine } from './straight'
import { at, noiseSource } from './test-pictures'

const toRadians = (degrees: number): number => (degrees * Math.PI) / 180

/** Points one pixel apart along two straight arms of 8, with a corner of the given turn between them. */
function cornerPoints(turn: number): readonly Point[] {
  const before = Array.from({ length: 8 }, (_, i) => at(i - 8, 0))
  const after = Array.from({ length: 9 }, (_, i) => at(i * Math.cos(toRadians(turn)), i * Math.sin(toRadians(turn))))
  return [...before, ...after]
}

/** Points one pixel apart along a circle. */
const arcPoints = (radius: number): readonly Point[] =>
  Array.from({ length: 17 }, (_, i) => at(radius * Math.sin(i / radius), radius * Math.cos(i / radius)))

const shaken = (points: readonly Point[], strength: number): readonly Point[] => {
  const noise = noiseSource(8)
  return points.map(({ x, y }) => at(x + strength * noise(), y + strength * noise()))
}

const misfitOf = (points: readonly Point[]): number =>
  cornerMisfit(points, fitLine(points.slice(0, 6)), fitLine(points.slice(-6)))

describe('cornerMisfit', () => {
  test.each([40, 60, 90, 120])('is small for a corner that turns %i degrees', (turn) => {
    expect(misfitOf(shaken(cornerPoints(turn), 0.05))).toBeLessThan(0.4)
  })

  test.each([9, 12, 20, 50])('is large for a circle of radius %i', (radius) => {
    expect(misfitOf(shaken(arcPoints(radius), 0.05))).toBeGreaterThan(0.6)
  })

  test('is not small for a straight line, which has no corner', () => {
    const line = Array.from({ length: 17 }, (_, i) => at(i, 0))
    expect(misfitOf(line) <= 0.5).toBe(false)
    expect(misfitOf(shaken(line, 0.1))).toBeGreaterThan(0.6)
  })
})
