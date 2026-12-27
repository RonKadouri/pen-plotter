import { describe, expect, test } from 'vitest'
import { DEFAULT_PROFILE } from '../core/profile'
import type { Point } from '../core/types'
import { applyMeasurement, CALIBRATION_SQUARE, calibrationStrokes } from './calibration'

const TARGET: Point = { x: 90, y: 80 }
const onTarget = { dotX: TARGET.x, dotY: TARGET.y }

describe('calibrationStrokes', () => {
  test('is a dot in the middle, then a closed 50 mm square around it', () => {
    expect(CALIBRATION_SQUARE).toBe(50)
    expect(calibrationStrokes(TARGET)).toEqual([
      { points: [TARGET], closed: false, pen: 0 },
      {
        points: [
          { x: 65, y: 55 },
          { x: 115, y: 55 },
          { x: 115, y: 105 },
          { x: 65, y: 105 },
        ],
        closed: true,
        pen: 0,
      },
    ])
  })
})

describe('applyMeasurement', () => {
  test('keeps the profile when the dot is on target', () => {
    expect(applyMeasurement(DEFAULT_PROFILE, TARGET, onTarget)).toEqual(DEFAULT_PROFILE)
  })

  test('a dot too far right means the pen sits further right than the profile says', () => {
    const { penOffset } = applyMeasurement(DEFAULT_PROFILE, TARGET, { ...onTarget, dotX: 92.3 })
    expect(penOffset).toEqual({ x: 2.3, y: 15 })
  })

  test('a dot too far from you means the pen sits less far in front of the nozzle', () => {
    const { penOffset } = applyMeasurement(DEFAULT_PROFILE, TARGET, { ...onTarget, dotY: 82.3 })
    expect(penOffset).toEqual({ x: 0, y: 12.7 })
  })

  test('takes the lean out of y when the height was corrected since: 1 mm lower explains 0.36 mm of the way back', () => {
    const lower = { ...DEFAULT_PROFILE, contactZ: 11 }
    expect(applyMeasurement(DEFAULT_PROFILE, TARGET, onTarget, lower)).toEqual({ ...lower, penOffset: { x: 0, y: 15.36 } })
  })

  describe('on a file made with another profile than the one there is now', () => {
    const measured = { dotX: 92.3, dotY: 82.6 }
    const now = { ...DEFAULT_PROFILE, contactZ: 13 }
    const once = applyMeasurement(DEFAULT_PROFILE, TARGET, measured, now)

    test('gives the same again when it is applied twice', () => {
      expect(once.penOffset.x).toBe(2.3)
      expect(applyMeasurement(DEFAULT_PROFILE, TARGET, measured, once)).toEqual(once)
    })

    test('corrects a typing mistake as if it had never been applied', () => {
      const wrong = applyMeasurement(DEFAULT_PROFILE, TARGET, { dotX: 98, dotY: 71 }, now)
      expect(applyMeasurement(DEFAULT_PROFILE, TARGET, measured, wrong)).toEqual(once)
    })

    test('keeps the speeds and the height that were chosen since', () => {
      const tuned = { ...once, drawSpeed: 12 }
      expect(applyMeasurement(DEFAULT_PROFILE, TARGET, measured, tuned)).toEqual(tuned)
    })
  })

  test('rounds the offsets to 0.01 mm and never gives minus zero', () => {
    const { penOffset } = applyMeasurement(DEFAULT_PROFILE, TARGET, { ...onTarget, dotX: 89.999, dotY: 80.126 })
    expect(penOffset).toEqual({ x: 0, y: 14.87 })
  })

  test('returns a new profile and leaves the old one as it was', () => {
    const frozen = Object.freeze({ ...DEFAULT_PROFILE, penOffset: Object.freeze({ ...DEFAULT_PROFILE.penOffset }) })
    const corrected = applyMeasurement(frozen, TARGET, { dotX: 91, dotY: 79 })
    expect(corrected).not.toBe(frozen)
    expect(frozen).toEqual(DEFAULT_PROFILE)
  })

  test.each([
    ['the dot', { ...onTarget, dotX: Number.NaN }],
    ['the dot', { ...onTarget, dotY: Infinity }],
  ])('refuses a measurement of %s that is not a number', (_name, measured) => {
    expect(() => applyMeasurement(DEFAULT_PROFILE, TARGET, measured)).toThrow(RangeError)
  })
})
