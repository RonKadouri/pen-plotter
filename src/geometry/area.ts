import { heightsOf } from '../core/heights'
import { CLIP_MARGIN } from '../core/printers'
import type { Bounds, Paper, Profile } from '../core/types'

/**
 * The part of the sheet the tip can reach, in paper millimetres: on the sheet, over the bed, and with the
 * nozzle on the bed at every height a line needs, and clear of the clips that hold the sheet at the left and
 * right edges of the bed. Pressing the leaning pen from contact to drawing height
 * slides the tip forward, so the nozzle moves back to make up for it. That sets the far limit, and
 * contact height sets the near one. Null when nothing can be reached.
 */
export function drawingArea(profile: Profile, paper: Paper): Bounds | null {
  const { bed, penOffset, contactZ, leanDeg } = profile
  const { width, height, originX, originY } = paper
  const pressShift = Math.max(0, contactZ - heightsOf(profile).drawZ) * Math.tan((leanDeg * Math.PI) / 180)

  const minX = Math.max(0, CLIP_MARGIN - originX, penOffset.x - originX)
  const maxX = Math.min(width, bed.x - CLIP_MARGIN - originX, bed.x + penOffset.x - originX)
  const minY = Math.max(0, -originY, -penOffset.y - originY)
  const maxY = Math.min(height, bed.y - originY, bed.y - penOffset.y - pressShift - originY)

  // Asked this way round, a value that is not a number means "nothing can be reached".
  return maxX > minX && maxY > minY ? { minX, minY, maxX, maxY } : null
}
