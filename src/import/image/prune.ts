import type { MeasuredInk } from './distance'
import type { Branch, Graph } from './graph'
import { degrees, gapBetween, joinThrough, reversed } from './graph'

/**
 * Thinning also draws a line into every corner of the ink. There the ink narrows towards the tip by the sine
 * of half the corner's angle: 0.7 per pixel for a right angle. A drawn line keeps its width, more or less.
 */
const TAPER = 0.4
/** A side line must stick out of the line it leaves by at least this many half-widths of that line. */
const MIN_STICK_OUT = 0.75
/** And by this many pixels, because the edge of any scan is rough at that scale. */
const MIN_STICK_OUT_PIXELS = 3
/** But ink that goes on for this many times its own half-width is a line, however wide the thing it is attached to. */
const MIN_THIN_LENGTH = 4
/** Splashes at the edge of a solid area are thin as well. They hardly get longer than this many pixels. */
const MIN_THIN_PIXELS = 10
/** A mark whose centre line is shorter than this many half-widths is as good as round. */
const MIN_LINE_LENGTH = 1

/** Removes everything from a thinned drawing that shows the shape of the ink's edge and not a line of the drawing. */
export function prune(graph: Graph, ink: MeasuredInk): Graph {
  let { branches, loops, dots } = graph
  let isSettled = false
  while (!isSettled) {
    const trimmed = trimTips(branches, ink)
    const joined = joinThrough(dropWorstStubs(trimmed.branches, ink))
    isSettled = joined.branches.length === branches.length
    branches = joined.branches
    loops = [...loops, ...joined.loops]
    dots = [...dots, ...trimmed.dots]
  }
  const ends = degrees(branches)
  const isBlob = (branch: Branch): boolean => isFree(branch, ends) && isRound(branch, ink)
  const blobs = branches.filter(isBlob).map(({ cells }) => widestCell(cells, ink))
  return { branches: branches.filter((branch) => !isBlob(branch)), loops, dots: [...dots, ...blobs] }
}

const isFree = ({ from, to }: Branch, ends: ReadonlyMap<number, number>): boolean =>
  ends.get(from) === 1 && ends.get(to) === 1

const isRound = ({ cells }: Branch, ink: MeasuredInk): boolean =>
  lengthOf(cells, ink.stride) < MIN_LINE_LENGTH * ink.reach[widestCell(cells, ink)]

const widestCell = (cells: readonly number[], { reach }: MeasuredInk): number =>
  cells.reduce((widest, cell) => (reach[cell] > reach[widest] ? cell : widest))

/** Cuts the pointed part off every free end. A line that is nothing but point disappears; a whole mark leaves a dot. */
function trimTips(branches: readonly Branch[], ink: MeasuredInk): Pick<Graph, 'branches' | 'dots'> {
  const ends = degrees(branches)
  const trimmed = branches.map((branch) => {
    const first = ends.get(branch.from) === 1 ? tipLength(branch.cells, ink) : 0
    const last = ends.get(branch.to) === 1 ? tipLength(branch.cells.toReversed(), ink) : 0
    const cells = branch.cells.slice(first, branch.cells.length - last)
    return { ...branch, cells }
  })
  const left = trimmed.filter(({ cells }) => cells.length > 1)
  const attached = degrees(left)
  const lost = new Map<number, number>()
  trimmed.forEach(({ cells }, i) => {
    if (cells.length > 1) return
    const { from, to } = branches[i]
    const node = ends.get(from) === 1 ? to : from
    if (!attached.has(node)) lost.set(node, widestCell(branches[i].cells, ink))
  })
  return { branches: left, dots: [...lost.values()] }
}

/** Number of cells at the start of a line where the ink still narrows like a corner. */
function tipLength(cells: readonly number[], { reach, stride }: MeasuredInk): number {
  let tip = 0
  let best = reach[cells[0]]
  let travelled = 0
  let sinceTip = 0
  for (let i = 1; i < cells.length && sinceTip < thinLineLength(reach[cells[i]]); i++) {
    const step = gapBetween(cells[i - 1], cells[i], stride)
    travelled += step
    sinceTip += step
    const score = reach[cells[i]] - TAPER * travelled
    if (score <= best) continue
    tip = i
    best = score
    sinceTip = 0
  }
  return tip
}

/** Removes the least visible stub at each junction. One at a time, since the rest may then turn out to be one line. */
function dropWorstStubs(branches: readonly Branch[], ink: MeasuredInk): readonly Branch[] {
  const ends = degrees(branches)
  const worst = new Map<number, { readonly branch: Branch; readonly margin: number }>()
  for (const branch of branches) {
    if (isFree(branch, ends)) continue
    const outwards = ends.get(branch.from) === 1 ? reversed(branch) : branch
    if (ends.get(outwards.to) !== 1) continue
    const margin = visibleMargin(outwards.cells, ink)
    if (margin < 0 && margin < (worst.get(outwards.from)?.margin ?? 0)) worst.set(outwards.from, { branch, margin })
  }
  const dropped = new Set([...worst.values()].map(({ branch }) => branch))
  return branches.filter((branch) => !dropped.has(branch))
}

/** How far a side line sticks out beyond what is needed to count as one. Runs from the junction outwards. */
function visibleMargin(cells: readonly number[], { reach, stride }: MeasuredInk): number {
  const body = reach[cells[0]]
  const stickOut = lengthOf(cells, stride) + reach[cells[cells.length - 1]] - body
  /** Where the side line comes out of the ink of the other one. */
  const neck = cells.find((cell) => gapBetween(cells[0], cell, stride) >= body) ?? cells[0]
  return stickOut - Math.max(MIN_STICK_OUT_PIXELS, Math.min(MIN_STICK_OUT * body, thinLineLength(reach[neck])))
}

/** Ink of this half-width that goes on for so long without getting wider was drawn as a line. */
const thinLineLength = (halfWidth: number): number => Math.max(MIN_THIN_PIXELS, MIN_THIN_LENGTH * halfWidth)

function lengthOf(cells: readonly number[], stride: number): number {
  let length = 0
  for (let i = 1; i < cells.length; i++) length += gapBetween(cells[i - 1], cells[i], stride)
  return length
}
