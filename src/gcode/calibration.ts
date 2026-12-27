import { heightsOf } from '../core/heights'
import type { Point, Profile, Stroke } from '../core/types'
import { leanShift } from './nozzle'
import { roundToHundredth } from './numbers'

/** Side of the square in the calibration file, mm. */
export const CALIBRATION_SQUARE = 50

/** What the user measured after running the calibration file. */
export interface Measurement {
  /** Where the dot really is on the paper, from the sheet's front-left corner. */
  readonly dotX: number
  readonly dotY: number
}

/** A dot to measure the pen offset by, then a square around it to check the scale. */
export function calibrationStrokes(center: Point): readonly Stroke[] {
  const half = CALIBRATION_SQUARE / 2
  const [left, right] = [center.x - half, center.x + half]
  const [front, back] = [center.y - half, center.y + half]
  const corners = [
    { x: left, y: front },
    { x: right, y: front },
    { x: right, y: back },
    { x: left, y: back },
  ]
  return [
    { points: [center], closed: false, pen: 0 },
    { points: corners, closed: true, pen: 0 },
  ]
}

/**
 * The profile that puts the next dot on `expected`, given where the dot of a file made with `made`
 * landed. The offsets follow from that file alone, so the same measurement gives the same profile however
 * often it is applied. Everything it says nothing about stays as it is in `current`. Check the result before use.
 *
 * The spec subtracts the x offset from the nozzle position and adds the y offset, so a dot
 * too far right asks for a larger x offset and a dot too far back for a smaller y offset.
 * The dot was made at the draw height of that file. If the contact height was corrected since, part of the
 * error in y came from the lean and not from the offset.
 */
export function applyMeasurement(made: Profile, expected: Point, measured: Measurement, current: Profile = made): Profile {
  const { penOffset } = made
  const { drawZ } = heightsOf(made)
  const leanError = leanShift(made, drawZ) - leanShift(current, drawZ)
  return {
    ...current,
    penOffset: {
      x: roundToHundredth(penOffset.x + (measured.dotX - expected.x)),
      y: roundToHundredth(penOffset.y - (measured.dotY - expected.y) + leanError),
    },
  }
}
