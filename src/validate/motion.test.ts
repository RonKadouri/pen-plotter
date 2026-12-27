import { describe, expect, test } from 'vitest'
import type { MoveEffect } from './line'
import { follow, isKnown, isMovement, UNKNOWN } from './motion'

const move = (named: Partial<MoveEffect>): MoveEffect => ({
  kind: 'move',
  rapid: false,
  x: null,
  y: null,
  z: null,
  feed: null,
  ...named,
})

describe('follow', () => {
  test('changes only the axes that the line names', () => {
    expect(follow({ x: 1, y: 2, z: 3 }, move({ y: 9 }))).toEqual({ x: 1, y: 9, z: 3 })
  })

  test('zero is a place like any other', () => {
    expect(follow({ x: 1, y: 2, z: 3 }, move({ x: 0, y: 0, z: 0 }))).toEqual({ x: 0, y: 0, z: 0 })
  })

  test('an axis that was never named stays unknown', () => {
    expect(follow(UNKNOWN, move({ z: 30 }))).toEqual({ x: null, y: null, z: 30 })
  })
})

describe('isKnown', () => {
  test('is true at zero', () => {
    expect(isKnown({ x: 0, y: 0, z: 0 })).toBe(true)
  })

  test.each([
    { x: null, y: 0, z: 0 },
    { x: 0, y: null, z: 0 },
    { x: 0, y: 0, z: null },
  ])('is false as long as one axis is missing: %o', (position) => {
    expect(isKnown(position)).toBe(false)
  })
})

describe('isMovement', () => {
  test.each([{ x: 0 }, { y: 0 }, { z: 0 }])('is true for a line that names an axis: %o', (named) => {
    expect(isMovement(move(named))).toBe(true)
  })

  test('is false for a line that only sets the speed', () => {
    expect(isMovement(move({ feed: 600 }))).toBe(false)
  })
})
