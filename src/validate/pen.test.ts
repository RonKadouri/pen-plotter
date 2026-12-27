import { describe, expect, test } from 'vitest'
import { DEFAULT_PROFILE } from '../core/profile'
import type { Point } from '../core/types'
import { createPen, inkOf, shareBelow, tipAt, touches } from './pen'

const pen = createPen(DEFAULT_PROFILE)

const expectPoint = (actual: Point | undefined, x: number, y: number): void => {
  expect(actual?.x).toBeCloseTo(x, 6)
  expect(actual?.y).toBeCloseTo(y, 6)
}

describe('tipAt', () => {
  test('is 15 mm in front of the nozzle at the contact height and above it', () => {
    expectPoint(tipAt(pen, { x: 60, y: 95, z: 12 }), 60, 80)
    expectPoint(tipAt(pen, { x: 60, y: 95, z: 30 }), 60, 80)
  })

  test('slides 0.73 mm further forward when pressed from 12 to 10 mm, as the spec says', () => {
    expect(tipAt(pen, { x: 60, y: 95, z: 10 }).y).toBeCloseTo(80 - 0.73, 2)
  })

  test('stays put during the press of the spec, to within the rounding of the file', () => {
    expect(tipAt(pen, { x: 60, y: 95.73, z: 10 }).y).toBeCloseTo(80, 2)
  })

  test('is to the right of the nozzle when the x offset is positive', () => {
    const shifted = createPen({ ...DEFAULT_PROFILE, penOffset: { x: 3, y: 15 } })
    expectPoint(tipAt(shifted, { x: 60, y: 95, z: 12 }), 63, 80)
  })
})

describe('touches', () => {
  test('starts at the contact height', () => {
    expect(touches(pen, 12)).toBe(true)
    expect(touches(pen, 12.01)).toBe(false)
  })

  test('allows for a contact height that was rounded up when it was written', () => {
    expect(touches(createPen({ ...DEFAULT_PROFILE, contactZ: 12.006 }), 12.01)).toBe(true)
    expect(touches(pen, pen.touchZ)).toBe(true)
  })
})

describe('inkOf', () => {
  test('is null while the pen is in the air', () => {
    expect(inkOf(pen, { x: 0, y: 20, z: 16 }, { x: 90, y: 95, z: 12.5 }, pen.contactZ)).toBeNull()
  })

  test('is the whole of a move on the paper', () => {
    const ink = inkOf(pen, { x: 60, y: 95, z: 12 }, { x: 90, y: 105, z: 12 }, pen.contactZ)
    expectPoint(ink?.start, 60, 80)
    expectPoint(ink?.end, 90, 90)
  })

  test('is one spot when the pen comes straight down', () => {
    const ink = inkOf(pen, { x: 60, y: 95, z: 16 }, { x: 60, y: 95, z: 12 }, pen.contactZ)
    expectPoint(ink?.start, 60, 80)
    expectPoint(ink?.end, 60, 80)
  })

  test('starts where a slanted descent reaches the paper', () => {
    const ink = inkOf(pen, { x: 0, y: 95, z: 16 }, { x: 60, y: 95, z: 10 }, pen.contactZ)
    expectPoint(ink?.start, 40, 80)
    expectPoint(ink?.end, 60, 95 - 15 - 2 * Math.tan((20 * Math.PI) / 180))
  })

  test('ends where a slanted lift leaves the paper', () => {
    const ink = inkOf(pen, { x: 0, y: 95, z: 10 }, { x: 60, y: 95, z: 16 }, pen.contactZ)
    expectPoint(ink?.end, 20, 80)
  })
})

describe('inkOf with a cautious landing height', () => {
  test('starts a little earlier', () => {
    const [from, to] = [{ x: 0, y: 95, z: 16 }, { x: 60, y: 95, z: 10 }]
    const early = inkOf(pen, from, to, pen.touchZ)
    expect(early?.start.x).toBeCloseTo(40 - 0.0051 * 10, 6)
    expect(early?.end).toEqual(inkOf(pen, from, to, pen.contactZ)?.end)
  })
})

describe('inkOf at a contact height that was rounded up when it was written', () => {
  const rounded = createPen({ ...DEFAULT_PROFILE, contactZ: 12.006 })

  test('is one spot for a pen that comes down or goes up in place', () => {
    const above = { x: 60, y: 95, z: 16 }
    const touching = { x: 60, y: 95, z: 12.01 }
    const spot = { start: { x: 60, y: 80 }, end: { x: 60, y: 80 } }
    expect(inkOf(rounded, above, touching, rounded.contactZ)).toEqual(spot)
    expect(inkOf(rounded, touching, above, rounded.contactZ)).toEqual(spot)
  })

  test('never reaches past the end of a slanted move', () => {
    const ink = inkOf(rounded, { x: 0, y: 95, z: 16 }, { x: 60, y: 95, z: 12.01 }, rounded.contactZ)
    expect(ink).toEqual({ start: { x: 60, y: 80 }, end: { x: 60, y: 80 } })
  })
})

describe('shareBelow', () => {
  test.each([
    ['a level move under the height', 14, 14, 1],
    ['a level move above it', 17, 17, 0],
    ['a level move exactly at it', 16, 16, 1],
    ['a descent through it', 20, 12, 0.5],
    ['a climb through it', 12, 20, 0.5],
    ['a move that only starts at it', 16, 20, 0],
    ['a move that ends at it from below', 10, 16, 1],
  ])('%s', (_name, from, to, share) => {
    expect(shareBelow(16, from, to)).toBeCloseTo(share, 9)
  })
})
