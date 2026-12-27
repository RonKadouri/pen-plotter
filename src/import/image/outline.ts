import type { GrayImage, Point, Shape, SubPath } from '../../core/types'
import { MM_PER_PIXEL } from './gray'
import type { InkField, TraceOptions } from './ink'
import { inkField } from './ink'
import { cellCenter } from './probe'
import { simplify } from './simplify'
import type { EdgePoint } from './stairs'
import { smoothStairs } from './stairs'

/** Points closer than this many pixels to the straight line between their neighbours are left out. */
const TOLERANCE = 0.05
/** Fewer corners than this enclose nothing. */
const MIN_CORNERS = 3
/** Share of the picture's whole contrast between two neighbours that leaves no room for a grey in between. */
const HARD_STEP = 0.9
const HALF_PIXEL = 0.5
/** Headings are counted in quarter turns from "to the right", clockwise. */
const QUARTERS = 4
const DOWN = 1

/** Finds the point on the edge between an ink cell and the paper cell beside it. */
type EdgeFinder = (ink: number, paper: number) => EdgePoint

/**
 * The edges of the ink, for logos and silhouettes: one shape with every contour in it, holes included.
 * An edge runs where the grey between two pixels crosses the threshold, so it is as smooth as the picture.
 */
export function traceOutline(image: GrayImage, options: TraceOptions): readonly Shape[] {
  const contours = contoursOf(inkField(image, options), HARD_STEP * contrastOf(image))
    .filter((contour) => pixelsAcross(contour) > options.minSize)
    .map((contour) => simplify(smoothStairs(contour), TOLERANCE, true))
    .filter((contour) => contour.length >= MIN_CORNERS)
  return contours.length === 0 ? [] : [{ subPaths: contours.map(toSubPath), fill: 'evenodd' }]
}

function toSubPath(contour: readonly Point[]): SubPath {
  const [start, ...rest] = contour.map(({ x, y }) => ({ x: x * MM_PER_PIXEL, y: y * MM_PER_PIXEL }))
  return { start, segments: rest.map((to) => ({ kind: 'line', to })), closed: true }
}

/** From the darkest to the lightest grey, on the scale of the ink field, which counts in halves. */
function contrastOf({ data }: GrayImage): number {
  let [darkest, lightest] = [data[0], data[0]]
  for (const grey of data) {
    if (grey < darkest) darkest = grey
    if (grey > lightest) lightest = grey
  }
  return 2 * (lightest - darkest)
}

/**
 * The larger side of what a contour encloses, in whole pixels. The contour runs between the middles of the outermost
 * pixels and of those beside them, how far out depends on the threshold. So the middles inside are counted.
 */
function pixelsAcross(contour: readonly Point[]): number {
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const { x, y } of contour) {
    left = Math.min(left, x)
    right = Math.max(right, x)
    top = Math.min(top, y)
    bottom = Math.max(bottom, y)
  }
  const between = (from: number, to: number): number => Math.ceil(to - HALF_PIXEL) - Math.floor(from - HALF_PIXEL) - 1
  return Math.max(between(left, right), between(top, bottom))
}

/** All contours, each without a repeated first point. `hardStep` is the least difference between black and white. */
function contoursOf(field: InkField, hardStep: number): readonly (readonly EdgePoint[])[] {
  const { stride, values, runs } = field
  const edgeBetween: EdgeFinder = (ink, paper) => {
    const step = values[ink] - values[paper]
    const share = values[ink] / step
    const [from, to] = [cellCenter(ink, stride), cellCenter(paper, stride)]
    const isHard = step >= hardStep && !isMargin(field, paper)
    return { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share, slack: isHard ? HALF_PIXEL : 0 }
  }
  const visited = new Uint8Array(values.length)
  const contours: (readonly EdgePoint[])[] = []
  // Every contour, around ink or around a hole in it, passes the start of some run of ink.
  for (let i = 0; i < runs.length; i += 2) {
    if (visited[runs[i]] === 0) contours.push(followEdge(field, runs[i], visited, edgeBetween))
  }
  return contours
}

/**
 * Walks along an edge with ink on the left and paper on the right, until it is back where it began: heading
 * down between the ink cell `start` and the paper beside it. Marks all cells it has passed that way.
 */
function followEdge(
  field: InkField,
  start: number,
  visited: Uint8Array,
  edgeBetween: EdgeFinder,
): readonly EdgePoint[] {
  const { stride, values } = field
  // Right, down, left and up. The paper lies one quarter turn clockwise from the way ahead.
  const steps = [1, stride, -1, -stride]
  const contour: EdgePoint[] = []
  let ink = start
  let heading = DOWN
  do {
    if (heading === DOWN) visited[ink] = 1
    const ahead = steps[heading]
    const paper = ink + steps[(heading + 1) % QUARTERS]
    const edge = edgeBetween(ink, paper)
    contour.push(edge)

    const [aheadLeft, aheadRight] = [values[ink + ahead], values[paper + ahead]]
    // Where two ink cells touch only at a corner, the average grey there decides whether they belong together.
    const isJoined = values[ink] + values[paper] + aheadLeft + aheadRight > 0
    if (aheadRight > 0 && (aheadLeft > 0 || isJoined)) {
      ink = paper + ahead
      heading = (heading + 1) % QUARTERS
    } else if (aheadLeft > 0) {
      ink += ahead
    } else {
      if (isMargin(field, paper) || isMargin(field, ink + ahead)) {
        contour.push(squareCorner(cellCenter(ink, stride), edge, edgeBetween(ink, ink + ahead)))
      }
      heading = (heading + QUARTERS - 1) % QUARTERS
    }
  } while (ink !== start || heading !== DOWN)
  return contour
}

/** Ink that is cut off by the border of the picture meets it at a right angle and fills its corners. */
const squareCorner = (center: Point, edge: Point, nextEdge: Point): EdgePoint => ({
  x: edge.x + nextEdge.x - center.x,
  y: edge.y + nextEdge.y - center.y,
  slack: 0,
})

const isMargin = ({ stride, rows }: InkField, cell: number): boolean =>
  cell < stride || cell >= (rows - 1) * stride || cell % stride === 0 || cell % stride === stride - 1
