import { HEIGHT_TEST, LOWEST_TEST_Z } from '../core/heights'
import type { Paper, Point, Profile } from '../core/types'
import { buildHeightTest, HEIGHT_TEST_SIZE, heightTestStrokes } from '../gcode/heightTest'
import { leanShift } from '../gcode/nozzle'
import { drawingArea } from '../geometry'
import { writeFile, type FileOptions, type JobOutput } from './job'

const HEIGHT_TEST_NAME = 'Height test'

/**
 * The middle of what the pen can reach, when there is room for every line around it. Nobody knows yet where
 * contact is, so the tip may slide this much further than the profile says, to the front or to the back.
 */
function middleOf(paper: Paper, profile: Profile): Point | null {
  const area = drawingArea(profile, paper)
  if (!area) return null
  const slide = leanShift({ ...profile, contactZ: HEIGHT_TEST.highestZ }, LOWEST_TEST_Z)
  const { minX, minY, maxX, maxY } = area
  const hasRoom = maxX - minX >= HEIGHT_TEST_SIZE.width && maxY - minY >= HEIGHT_TEST_SIZE.height + 2 * slide
  return hasRoom ? { x: (minX + maxX) / 2, y: (minY + maxY) / 2 } : null
}

/**
 * Lines at 13 heights, to see which ones reach the paper. They are counted afterwards, so there are 13 or none:
 * one that is cut or missing would give a wrong height.
 */
export function heightTestJob(paper: Paper, profile: Profile, { dryRun, date }: FileOptions): JobOutput {
  const middle = middleOf(paper, profile)
  const file = writeFile(middle ? heightTestStrokes(middle) : [], { name: HEIGHT_TEST_NAME, paper, profile, dryRun, date, isHeightTest: true }, buildHeightTest)
  return { ...file, clipped: 0, dropped: 0, ...(middle ? {} : { hasNoRoom: true }) }
}
