import type { Profile } from './types'

/**
 * Every height follows from the one at which the tip first touches the paper. The pen holder slides freely:
 * pushed up this far it rests on the paper by its own weight, which takes up small differences in height.
 * Going lower does not press harder. All in mm.
 */
const PRESS = 2
/** How far the tip is above the paper between lines. The clips that hold the sheet stand 1.8 mm high. */
const CLEARANCE = 4
/** How far below contact the nozzle may ever go. */
const LOWEST_BELOW_CONTACT = 4

export interface Heights {
  /** Pen down, drawing. */
  readonly drawZ: number
  /** Pen up, on the way to the next line. */
  readonly travelZ: number
  /** The lowest the nozzle may go. */
  readonly minZ: number
}

export const heightsOf = ({ contactZ }: Pick<Profile, 'contactZ'>): Heights => ({
  drawZ: contactZ - PRESS,
  travelZ: contactZ + CLEARANCE,
  minZ: contactZ - LOWEST_BELOW_CONTACT,
})

/**
 * The one file that draws at other heights, to find out where contact is: separate lines, each lower than the one
 * before. Its heights are the same whatever the profile says.
 */
export const HEIGHT_TEST = {
  lines: 13,
  /** mm along X. */
  length: 20,
  /** mm between neighbouring lines. */
  gap: 8,
  highestZ: 15,
  step: 0.5,
  /** Clear of the clips even when the pen already touches at the highest line. */
  travelZ: 20,
} as const

/** Line 1 is the highest. */
export const lineHeight = (line: number): number => HEIGHT_TEST.highestZ - HEIGHT_TEST.step * (line - 1)

export const HEIGHT_TEST_HEIGHTS: readonly number[] = Array.from({ length: HEIGHT_TEST.lines }, (_, i) => lineHeight(i + 1))

/** The height test may go down to its last line and no lower. */
export const LOWEST_TEST_Z = lineHeight(HEIGHT_TEST.lines)

/**
 * The contact height, from how many lines of the height test show: that of the highest one that does. Null when
 * none or all of them show, because then contact is somewhere outside the test, and for what is no number of lines.
 */
export function contactFromLines(visible: number): number | null {
  if (!Number.isInteger(visible) || visible < 1 || visible >= HEIGHT_TEST.lines) return null
  return lineHeight(HEIGHT_TEST.lines - visible + 1)
}
