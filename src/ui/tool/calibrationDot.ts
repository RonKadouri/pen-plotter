import { MOVE_DRAW, type Paper, type Point, type Profile, type Toolpath } from '../../core/types'
import { checkProfile } from '../../core/profileFile'
import { calibrationJob } from '../../pipeline'

/** Positions are written to a hundredth of a millimetre, and that is as exact as they get. */
const round = (value: number): number => Math.round(value * 100) / 100

function middleOfInk({ count, kinds, coords }: Toolpath): Point | null {
  const drawn = Array.from({ length: count }, (_, i) => i).filter((i) => kinds[i] === MOVE_DRAW)
  if (drawn.length === 0) return null
  const along = (axis: 0 | 1): number => {
    const values = drawn.flatMap((i) => [coords[i * 4 + axis] ?? 0, coords[i * 4 + 2 + axis] ?? 0])
    return (Math.min(...values) + Math.max(...values)) / 2
  }
  return { x: along(0), y: along(1) }
}

/** Where the calibration file puts its dot, from the sheet's front-left corner. Read from the file itself. */
export function dotOnSheet(paper: Paper, profile: Profile): Point | null {
  if (checkProfile(profile).length > 0) return null
  const middle = middleOfInk(calibrationJob(paper, profile, { dryRun: false, date: '' }).toolpath)
  return middle && { x: round(middle.x - paper.originX), y: round(middle.y - paper.originY) }
}
