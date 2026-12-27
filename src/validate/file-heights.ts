import { HEIGHT_TEST, HEIGHT_TEST_HEIGHTS, heightsOf, LOWEST_TEST_Z } from '../core/heights'
import { FLOOR_Z, HEIGHT_ROUNDING } from './limits'
import type { SafetyContext } from './limits'
import { createPen } from './pen'
import type { Pen } from './pen'

const FLOAT_NOISE = 1e-9

/** The heights a file is held to, and the pen it is judged with. */
export interface FileHeights {
  readonly pen: Pen
  /** The pen for every place its tip may be. It is one, unless the contact height is still to be found out. */
  readonly possiblePens: readonly Pen[]
  /** Ink is allowed at these heights only. */
  readonly drawHeights: readonly number[]
  /** How far off a height in the file may be from one of these. */
  readonly heightTolerance: number
  readonly travelZ: number
  /** The travel height as it may appear in the file, once rounding is allowed for. */
  readonly clearZ: number
  readonly minZ: number
  /** The same as it may appear in the file. Never under the floor, not even by rounding. */
  readonly lowestZ: number
}

/** Everything follows from the contact height in the profile. */
function ordinaryHeights({ profile }: SafetyContext): FileHeights {
  const { drawZ, travelZ, minZ } = heightsOf(profile)
  const pen = createPen(profile)
  return {
    pen,
    possiblePens: [pen],
    drawHeights: [drawZ],
    heightTolerance: HEIGHT_ROUNDING,
    travelZ,
    clearZ: travelZ - HEIGHT_ROUNDING,
    minZ: Math.max(minZ, FLOOR_Z),
    lowestZ: Math.max(minZ - HEIGHT_ROUNDING, FLOOR_Z),
  }
}

/**
 * The height test keeps to its own heights, which are written exactly. The pen may touch from the first line down,
 * whatever the profile says. If it does so there, its tip has slid the furthest forward; if it does so only at the
 * last line, it has not slid at all. Wherever contact is, the tip is between those two.
 */
function testHeights({ profile }: SafetyContext): FileHeights {
  const { highestZ, travelZ } = HEIGHT_TEST
  const possiblePens = [highestZ, LOWEST_TEST_Z].map((contactZ) => createPen({ ...profile, contactZ }, highestZ))
  return {
    pen: createPen(profile, highestZ),
    possiblePens,
    drawHeights: HEIGHT_TEST_HEIGHTS,
    heightTolerance: FLOAT_NOISE,
    travelZ,
    clearZ: travelZ,
    minZ: LOWEST_TEST_Z,
    lowestZ: LOWEST_TEST_Z,
  }
}

export const fileHeights = (context: SafetyContext): FileHeights => (context.isHeightTest === true ? testHeights(context) : ordinaryHeights(context))
