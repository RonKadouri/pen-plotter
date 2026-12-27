import type { GrayImage } from '../../core/types'
import { checkImage } from './gray'

export interface TraceOptions {
  /** Pixels darker than this (0 to 255) are ink. */
  readonly threshold: number
  /** Trace light lines on a dark ground. */
  readonly invert: boolean
  /** Drop marks up to this many pixels across. */
  readonly minSize: number
}

/**
 * The picture as the tracers see it: one signed number per pixel, above zero on ink, below zero on
 * paper and never zero itself, so the edge of the ink runs exactly where the numbers would cross
 * zero. A margin of one cell of paper surrounds the picture and spares every neighbour lookup a
 * bounds check.
 */
export interface InkField {
  /** Cells per row, margin included. */
  readonly stride: number
  readonly rows: number
  readonly values: Int16Array
  /**
   * The runs of ink in all rows: the first cell of a run, the first cell after it, the first of the next run
   * and so on. Most of a page is paper, which nobody has to look at again once these are known.
   */
  readonly runs: readonly number[]
}

const MAX_GREY = 255
/** A gap narrower than this share of the line around it is a flaw in the ink. The eye of a drawn loop is wider. */
const FLAW_WIDTH = 0.5

export function inkField(image: GrayImage, { threshold, invert, minSize }: TraceOptions): InkField {
  checkImage(image)
  if (!(threshold >= 0 && threshold <= MAX_GREY)) {
    throw new RangeError(`The threshold must be between 0 and ${MAX_GREY}, got ${threshold}`)
  }
  if (!(minSize >= 0)) throw new RangeError(`The smallest size must be 0 or more pixels, got ${minSize}`)
  const { width, height, data } = image
  const stride = width + 2
  const values = new Int16Array(stride * (height + 2))
  // Doubled, so the edge can sit halfway between the last grey that is ink and the first that is paper.
  const edge = 2 * Math.ceil(threshold) - 1
  const sign = invert ? -1 : 1
  for (let y = 0; y < height; y++) {
    const row = (y + 1) * stride + 1
    for (let x = 0; x < width; x++) values[row + x] = sign * (edge - 2 * data[y * width + x])
  }
  mirrorIntoMargin(values, stride, height + 2)
  return { stride, rows: height + 2, values, runs: runsOf(values) }
}

function runsOf(values: Int16Array): readonly number[] {
  const runs: number[] = []
  for (let cell = 1; cell < values.length; cell++) {
    if (changesAt(cell, values)) runs.push(cell)
  }
  return runs
}

/** Whether a run of ink starts here or has just ended. */
const changesAt = (cell: number, values: Int16Array): boolean => values[cell] > 0 !== values[cell - 1] > 0

/** Sizes are whole, so the first one that stays is the next whole number. */
const dropSpecks = (field: InkField, minSize: number): InkField => flipSmallPatches(field, true, Math.floor(minSize) + 1)

/** Removes specks up to `minSize` across and closes flaws inside lines. */
export function cleanInk(field: InkField, minSize: number): InkField {
  const withoutSpecks = dropSpecks(field, minSize)
  return flipSmallPatches(withoutSpecks, false, typicalLineWidth(withoutSpecks) * FLAW_WIDTH)
}

/** The picture itself with paper where its specks were, for a tracer that goes on to change its size. */
export function eraseSpecks(image: GrayImage, options: TraceOptions): GrayImage {
  const field = inkField(image, options)
  const { stride, values } = dropSpecks(field, options.minSize)
  const paper = options.invert ? 0 : MAX_GREY
  const data = image.data.map((grey, i) => {
    const cell = (Math.floor(i / image.width) + 1) * stride + (i % image.width) + 1
    return field.values[cell] > 0 && values[cell] < 0 ? paper : grey
  })
  return { ...image, data }
}

/** The eight cells around a cell, clockwise from the one above it, as steps in the array. */
export const stepsAround = (stride: number): readonly number[] => [
  -stride,
  -stride + 1,
  1,
  stride + 1,
  stride,
  stride - 1,
  -1,
  -stride - 1,
]

/** Equal and opposite to the pixel beside it puts the zero crossing on the border line itself. */
function mirrorIntoMargin(values: Int16Array, stride: number, rows: number): void {
  const mirror = (margin: number, inside: number): void => {
    values[margin] = -Math.abs(values[inside])
  }
  for (let start = stride; start < (rows - 1) * stride; start += stride) {
    mirror(start, start + 1)
    mirror(start + stride - 1, start + stride - 2)
  }
  const lastRow = (rows - 1) * stride
  for (let x = 0; x < stride; x++) {
    mirror(x, stride + x)
    mirror(lastRow + x, lastRow - stride + x)
  }
}

/**
 * The width of most of the ink along rows and columns. Lines cross many of them and a solid area only few for
 * its size, so a black shape does not make the eyes of small letters elsewhere on the page look like flaws.
 */
function typicalLineWidth({ stride, rows, values, runs }: InkField): number {
  const counts = new Uint32Array(Math.max(stride, rows))
  let crossings = 0
  const count = (width: number): void => {
    counts[width]++
    crossings++
  }
  for (let i = 0; i < runs.length; i += 2) {
    count(runs[i + 1] - runs[i])
    for (let top = runs[i]; top < runs[i + 1]; top++) {
      if (values[top - stride] > 0) continue
      let below = top + stride
      while (values[below] > 0) below += stride
      count((below - top) / stride)
    }
  }
  let width = 0
  for (let narrower = 0; 2 * narrower < crossings; narrower += counts[width]) width++
  return width
}

const UNSEEN = 0
const LARGE = 1
const CURRENT = 2

/**
 * Turns every connected patch of ink (or of paper) less than `limit` cells across into its opposite.
 * A patch is given up as soon as it is large enough or touches one that was, so the open page is not explored.
 */
function flipSmallPatches(field: InkField, ofInk: boolean, limit: number): InkField {
  const { stride, runs } = field
  const values = field.values.slice()
  const around = stepsAround(stride)
  // Ink hangs together diagonally, so paper must not, or two crossing diagonals could both be connected.
  const steps = ofInk ? around : around.filter((_, i) => i % 2 === 0)
  const seen = new Uint8Array(values.length)
  const isMember = (cell: number): boolean => values[cell] > 0 === ofInk

  // The leftmost cell of any patch is where its row changes from the other kind.
  for (let i = ofInk ? 0 : 1; i < runs.length; i += 2) {
    const start = runs[i]
    if (seen[start] !== UNSEEN) continue
    const patch = [start]
    seen[start] = CURRENT
    const isSmall = growPatch(patch, stride, steps, seen, isMember, limit)
    for (const cell of patch) {
      seen[cell] = LARGE
      if (isSmall) values[cell] = -values[cell]
    }
  }
  return { ...field, values, runs: runs.filter((cell) => changesAt(cell, values)) }
}

/** Adds connected cells to `patch`. False as soon as it turns out not to be a small one. */
function growPatch(
  patch: number[],
  stride: number,
  steps: readonly number[],
  seen: Uint8Array,
  isMember: (cell: number) => boolean,
  limit: number,
): boolean {
  let [left, top] = [patch[0] % stride, Math.floor(patch[0] / stride)]
  let [right, bottom] = [left, top]
  for (let next = 0; next < patch.length; next++) {
    const cell = patch[next]
    const x = cell % stride
    const y = Math.floor(cell / stride)
    left = Math.min(left, x)
    right = Math.max(right, x)
    top = Math.min(top, y)
    bottom = Math.max(bottom, y)
    if (Math.max(right - left, bottom - top) + 1 >= limit) return false
    for (const step of steps) {
      const neighbour = cell + step
      if (seen[neighbour] === LARGE && isMember(neighbour)) return false
      if (seen[neighbour] !== UNSEEN || !isMember(neighbour)) continue
      seen[neighbour] = CURRENT
      patch.push(neighbour)
    }
  }
  return true
}
