import { HEIGHT_TEST, lineHeight, LOWEST_TEST_Z } from '../core/heights'
import type { Job, Point, Stroke } from '../core/types'
import { assemble } from './buildGcode'
import type { FileInfo } from './header'
import { formatNumber as num } from './numbers'
import { strokeLines } from './strokeLines'

/** The room its lines take, mm. */
export const HEIGHT_TEST_SIZE = { width: HEIGHT_TEST.length, height: HEIGHT_TEST.gap * (HEIGHT_TEST.lines - 1) } as const

/** One line below the other around `center`, the highest at the back, so that the front ones show first. */
export const heightTestStrokes = ({ x, y }: Point): readonly Stroke[] =>
  Array.from({ length: HEIGHT_TEST.lines }, (_, i) => {
    const row = y + HEIGHT_TEST_SIZE.height / 2 - HEIGHT_TEST.gap * i
    const half = HEIGHT_TEST_SIZE.width / 2
    return { points: [{ x: x - half, y: row }, { x: x + half, y: row }], closed: false, pen: 0 }
  })

const { lines, highestZ, step, travelZ } = HEIGHT_TEST

const heightFacts = (contactZ: number): readonly string[] => [
  `Height test: ${lines} lines, the one at the back at ${num(highestZ)} mm, each of the others ${num(step)} mm lower`,
  `Contact height in the pen profile: ${num(contactZ)} mm`,
  `Travel height: ${num(travelZ)} mm`,
  `Lowest height allowed: ${num(LOWEST_TEST_Z)} mm`,
]

/** An ordinary file but for its heights: every stroke has its own, and the way between them is higher. */
export function buildHeightTest({ paper, strokes, profile }: Job, info: FileInfo): string {
  const body = strokes.flatMap((stroke, i) => strokeLines(stroke, paper, profile, { drawZ: lineHeight(i + 1), travelZ }))
  return assemble({ body, heightFacts: heightFacts(profile.contactZ), travelZ, drawZ: LOWEST_TEST_Z }, paper, profile, info)
}
