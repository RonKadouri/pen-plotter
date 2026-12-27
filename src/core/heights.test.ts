import { describe, expect, test } from 'vitest'
import { contactFromLines, HEIGHT_TEST, heightsOf, lineHeight } from './heights'
import { DEFAULT_PROFILE, PROFILE_LIMITS } from './profile'
import { FLOOR_Z } from '../validate/limits'
import { leanShift } from '../gcode/nozzle'

describe('the heights that follow from the contact height', () => {
  test('are the ones from the spec at 12 mm', () => {
    expect(heightsOf(DEFAULT_PROFILE)).toEqual({ drawZ: 10, travelZ: 16, minZ: 8 })
  })

  test.each([9, 9.5, 12.37, 15])('move with it: contact at %f mm', (contactZ) => {
    const { drawZ, travelZ, minZ } = heightsOf({ contactZ })
    expect([drawZ - contactZ, travelZ - contactZ, minZ - contactZ]).toEqual([expect.closeTo(-2, 9), expect.closeTo(4, 9), expect.closeTo(-4, 9)])
  })

  test('stay above the floor and under the height test’s own travel, wherever contact may be', () => {
    const { min, max } = PROFILE_LIMITS.contactZ
    expect(heightsOf({ contactZ: min }).minZ).toBeGreaterThanOrEqual(FLOOR_Z)
    expect(heightsOf({ contactZ: max }).travelZ).toBeLessThan(HEIGHT_TEST.travelZ)
  })

  test('put the pen 15.00 mm in front of the nozzle at contact and 15.73 mm when it draws', () => {
    const offsetAt = (z: number): string => (DEFAULT_PROFILE.penOffset.y + leanShift(DEFAULT_PROFILE, z)).toFixed(2)
    expect(offsetAt(DEFAULT_PROFILE.contactZ)).toBe('15.00')
    expect(offsetAt(heightsOf(DEFAULT_PROFILE).drawZ)).toBe('15.73')
    expect(offsetAt(heightsOf(DEFAULT_PROFILE).travelZ)).toBe('15.00')
  })
})

describe('the height test', () => {
  test('draws 13 lines from 15 mm down to 9 mm, half a millimetre apart', () => {
    const heights = Array.from({ length: HEIGHT_TEST.lines }, (_, i) => lineHeight(i + 1))
    expect(heights).toEqual([15, 14.5, 14, 13.5, 13, 12.5, 12, 11.5, 11, 10.5, 10, 9.5, 9])
  })

  test('gives the contact height from the number of lines that show', () => {
    expect(contactFromLines(7)).toBe(12)
    const found = Array.from({ length: 12 }, (_, i) => contactFromLines(i + 1))
    expect(found).toEqual([9, 9.5, 10, 10.5, 11, 11.5, 12, 12.5, 13, 13.5, 14, 14.5])
    // The spec's first formula, by the first line that shows.
    expect(found).toEqual(found.map((_, i) => 15 - 0.5 * (14 - (i + 1) - 1)))
  })

  test.each([0, 13, -1, 14, 6.5, NaN, Infinity])('gives nothing for %f lines', (lines) => {
    expect(contactFromLines(lines)).toBeNull()
  })

  test('can give every height the profile takes, and no other', () => {
    const found = Array.from({ length: 12 }, (_, i) => contactFromLines(i + 1) ?? NaN)
    expect(Math.min(...found)).toBe(PROFILE_LIMITS.contactZ.min)
    expect(Math.max(...found)).toBeLessThan(PROFILE_LIMITS.contactZ.max)
    expect(PROFILE_LIMITS.contactZ).toEqual({ min: 9, max: 15 })
  })
})
