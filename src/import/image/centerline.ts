import type { GrayImage, Point, Shape } from '../../core/types'
import type { MeasuredInk } from './distance'
import { edgeDistance } from './distance'
import { checkImage, doubleSize, limitSize, MAX_IMAGE_SIDE, MM_PER_PIXEL } from './gray'
import { countNodeCells, skeletonGraph } from './graph'
import type { TraceOptions } from './ink'
import { cleanInk, eraseSpecks, inkField } from './ink'
import { placeJunctions } from './junctions'
import { cellCenter, centerSamples, distanceToEdge } from './probe'
import { prune } from './prune'
import { settleLine, settleLoop } from './settle'
import { thin } from './thin'

/** Pictures with at most this many pixels are traced at twice their size. */
const MAX_DOUBLED_PIXELS = (MAX_IMAGE_SIDE / 2) ** 2
/**
 * A picture with more ends and crossings is not a drawing but a texture: a photo printed in dots, or the grain
 * of the paper. It is averaged down until that has become the grey it stands for. Even a grid of 160 by 160
 * lines stays below this, and a drawing by hand has less than a hundredth of it.
 */
const MAX_NODE_CELLS = 150_000

/**
 * One pen line down the middle of every drawn line, for scanned sketches. The ink is thinned to find out
 * which lines there are and how they connect; where exactly they run is then measured from the grey
 * edges of the ink.
 *
 * Small pictures have lines only a few pixels wide. Their greys tell more than one pixel each can hold
 * once it is either ink or paper, so they are enlarged first.
 */
export function traceCenterline(image: GrayImage, options: TraceOptions): readonly Shape[] {
  checkImage(image)
  const isSmall = image.data.length <= MAX_DOUBLED_PIXELS
  if (!isSmall) return shapesOf(image, options, { x: MM_PER_PIXEL, y: MM_PER_PIXEL })
  // Enlarging blurs the edges, and how wide a speck looks then depends on the threshold. So they go first.
  const larger = doubleSize(eraseSpecks(image, options))
  return shapesOf(larger, { ...options, minSize: 2 * options.minSize }, { x: MM_PER_PIXEL / 2, y: MM_PER_PIXEL / 2 }, false)
}

/** `mmPerPixel` can differ a little from side to side: half of an odd number of pixels is rounded. */
function shapesOf(image: GrayImage, options: TraceOptions, mmPerPixel: Point, hasSpecks = true): readonly Shape[] {
  const field = cleanInk(inkField(image, options), hasSpecks ? options.minSize : 0)
  const ink: MeasuredInk = { ...field, reach: edgeDistance(field) }
  const skeleton = thin(ink)
  if (countNodeCells(skeleton, ink.stride) > MAX_NODE_CELLS) {
    const half = limitSize(image, Math.ceil(Math.max(image.width, image.height) / 2))
    const wider = { x: (mmPerPixel.x * image.width) / half.width, y: (mmPerPixel.y * image.height) / half.height }
    return shapesOf(half, { ...options, minSize: options.minSize / 2 }, wider)
  }
  const graph = prune(skeletonGraph(skeleton, ink.stride), ink)
  const measured = graph.branches.map((branch) => ({ ...branch, samples: centerSamples(branch.cells, false, ink) }))

  const settled = placeJunctions(measured, ink).map((strand) => settleLine(strand, ink))
  const lines = settled.filter(isGoingSomewhere).map((line) => toShape(line, false, mmPerPixel))
  const loops = graph.loops.map((cells) => toShape(settleLoop(centerSamples(cells, true, ink), ink), true, mmPerPixel))
  const dots = graph.dots.map((cell) => toShape([middleOfBlob(cell, ink)], false, mmPerPixel))
  return [...lines, ...loops, ...dots]
}

/** False for a loop around so small a gap that nothing was left of it once it was smooth. */
const isGoingSomewhere = ([start, ...rest]: readonly Point[]): boolean =>
  rest.length === 0 || rest.some(({ x, y }) => x !== start.x || y !== start.y)

function toShape(line: readonly Point[], closed: boolean, mmPerPixel: Point): Shape {
  const [start, ...rest] = line.map(({ x, y }) => ({ x: x * mmPerPixel.x, y: y * mmPerPixel.y }))
  return { subPaths: [{ start, segments: rest.map((to) => ({ kind: 'line', to })), closed }], fill: null }
}

/** Halfway between the edges, first from side to side and then from top to bottom. */
function middleOfBlob(cell: number, ink: MeasuredInk): Point {
  const { x, y } = cellCenter(cell, ink.stride)
  // There is always an edge to be found, because the margin around the picture counts as paper.
  const toEdge = (from: Point, stepX: number, stepY: number): number =>
    distanceToEdge(ink, from, { x: stepX, y: stepY }, Infinity)
  const middle = { x: x + (toEdge({ x, y }, 1, 0) - toEdge({ x, y }, -1, 0)) / 2, y }
  return { x: middle.x, y: y + (toEdge(middle, 0, 1) - toEdge(middle, 0, -1)) / 2 }
}
