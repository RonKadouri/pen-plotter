import { describe, expect, test } from 'vitest'
import type { Point } from '../../core/types'
import type { Arm } from './arms'
import { armOf, hasCorner, pairUp, pathThrough } from './arms'
import type { Sample } from './probe'
import { at, distance } from './test-pictures'

const REACH = 3
const BLUR = 4

/** Samples a pixel apart from the junction at 0, 0 outwards. The first few lie in the blur and are not trusted. */
const armAlong = (pointAt: (away: number) => Point, length = 40): Arm =>
  armOf(
    Array.from({ length }, (_, i): Sample => ({ ...pointAt(i), weight: i < BLUR ? 0.01 : 1, reach: REACH })),
  )

const straightArm = (degrees: number, length?: number): Arm => {
  const angle = (degrees * Math.PI) / 180
  return armAlong((away) => at(away * Math.cos(angle), away * Math.sin(angle)), length)
}

/** An arm along a circle that passes through 0, 0 going right, seen in the given direction (1 or -1). */
const ringArm = (radius: number, direction: number): Arm =>
  armAlong((away) => at(direction * radius * Math.sin(away / radius), radius * (1 - Math.cos(away / radius))))

describe('armOf', () => {
  test('aims along the part of the line that is clear of the junction', () => {
    const bent = armAlong((away) => (away < BLUR ? at(away, away) : at(away, BLUR)))
    expect(bent.aim?.direction.x).toBeCloseTo(1, 9)
    expect(bent.aim?.through.y).toBeCloseTo(BLUR, 9)
  })

  test('looks far along a straight line, but only at the start of a curve', () => {
    const lengthOf = ({ near }: Arm): number => distance(near[0], near[near.length - 1])
    expect(lengthOf(straightArm(30))).toBeGreaterThan(3.5 * REACH)
    expect(lengthOf(ringArm(14, 1))).toBeLessThan(2.5 * REACH)
  })

  test('has no aim when the line never gets clear', () => {
    expect(straightArm(30, 5).aim).toBeNull()
  })
})

describe('pairUp', () => {
  const indexesOf = (arms: readonly Arm[]): readonly (readonly number[])[] =>
    pairUp(arms).map((pair) => pair.map((arm) => arms.indexOf(arm)).toSorted())

  test('matches the opposite arms of a crossing', () => {
    expect(indexesOf([0, 70, 180, 250].map((degrees) => straightArm(degrees))).toSorted()).toEqual([
      [0, 2],
      [1, 3],
    ])
  })

  test('matches the bar of a T and leaves its stem alone', () => {
    expect(indexesOf([0, 90, 180].map((degrees) => straightArm(degrees)))).toEqual([[0, 2]])
  })

  test('matches nothing where three straight lines meet at equal angles', () => {
    expect(indexesOf([0, 120, 240].map((degrees) => straightArm(degrees)))).toEqual([])
  })

  test('follows a small ring past the tip of a petal', () => {
    const arms = [ringArm(14, 1), straightArm(-115), ringArm(14, -1), straightArm(-65)]
    expect(indexesOf(arms)).toEqual([[0, 2]])
  })

  test('leaves arms without an aim alone', () => {
    expect(indexesOf([straightArm(0), straightArm(180, 5)])).toEqual([])
  })
})

describe('hasCorner', () => {
  test.each([25, 40, 70])('sees a line turn by %i degrees where it passes the junction', (turn) => {
    expect(hasCorner([straightArm(0), straightArm(180 - turn)])).toBe(true)
  })

  test.each([10, 14, 30])('sees none in a ring of radius %i', (radius) => {
    expect(hasCorner([ringArm(radius, 1), ringArm(radius, -1)])).toBe(false)
  })

  test('sees none in a straight line', () => {
    expect(hasCorner([straightArm(0), straightArm(180)])).toBe(false)
  })
})

describe('pathThrough', () => {
  test('bridges the junction with a line that carries on smoothly', () => {
    const path = pathThrough([straightArm(180), straightArm(0)])
    expect(Math.max(...path.map(({ y }) => Math.abs(y)))).toBeLessThan(1e-6)
    expect(Math.min(...path.map((point) => distance(point, at(0, 0))))).toBeLessThan(0.6)
  })

  test('stays on a ring', () => {
    const path = pathThrough([ringArm(14, 1), ringArm(14, -1)])
    const misses = path.map((point) => Math.abs(distance(point, at(0, 14)) - 14))
    expect(Math.max(...misses.slice(8, -8))).toBeLessThan(0.15)
  })
})
