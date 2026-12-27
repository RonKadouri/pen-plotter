import { describe, expect, test } from 'vitest'
import type { Point } from '../../core/types'
import { traceCenterline } from './centerline'
import { limitSize, MAX_IMAGE_SIDE } from './gray'
import { hatchTone } from './hatch-tone'
import { traceOutline } from './outline'
import type { PaintedLine } from './test-pictures'
import { addGrain, at, blankPage, circle, drawLines, largestGap, paintedPaths, repaint, tracedLines } from './test-pictures'
import { autoThreshold } from './threshold'

/** The spec wants a new threshold on screen within a second. */
const LIMIT_MS = 1000
const ROUNDS = 3
/** Computing is what counts here, not the clock, and next to other tests the clock runs on. */
const PATIENT = { timeout: 60_000 }
const CELL = 250

const steps = (count: number, pointAt: (share: number) => Point): readonly Point[] =>
  Array.from({ length: count + 1 }, (_, i) => pointAt(i / count))

/** A ring, a wave, a cross or a zigzag, each about 500 pixels of line, with lines 4 to 9 pixels wide. */
function motif(left: number, top: number, kind: number): readonly PaintedLine[] {
  const radius = 2 + ((left + 2 * top) % 1000) / 400
  const [x, y] = [left + CELL / 2 + 0.3, top + CELL / 2 - 0.2]
  const straight = (from: Point, to: Point): PaintedLine => ({
    points: steps(10, (share) => at(from.x + (to.x - from.x) * share, from.y + (to.y - from.y) * share)),
    radius,
  })
  const wave = steps(80, (share) => at(x - 100 + 200 * share, y + 50 * Math.sin(12 * share)))
  if (kind === 0) return [{ points: circle(at(x, y), 90), radius, closed: true }]
  if (kind === 1) return [{ points: wave, radius }]
  if (kind === 2) {
    return [straight(at(x - 90, y - 90), at(x + 90, y + 70)), straight(at(x - 90, y + 60), at(x + 90, y - 80))]
  }
  return [{ points: [at(x - 90, y + 80), at(x - 30, y - 80), at(x + 30, y + 80), at(x + 90, y - 80)], radius }]
}

const cells = Array.from({ length: (MAX_IMAGE_SIDE / CELL) ** 2 }, (_, i) => {
  const [column, row] = [i % (MAX_IMAGE_SIDE / CELL), Math.floor(i / (MAX_IMAGE_SIDE / CELL))]
  return motif(column * CELL, row * CELL, (column + row) % 4)
})
const paper = repaint(blankPage(MAX_IMAGE_SIDE, MAX_IMAGE_SIDE), (_, x, y) => 240 - 0.012 * x - 0.01 * y)
const scan = addGrain(drawLines(paper, cells.flat(), 45), 14, 6)
const options = { threshold: autoThreshold(scan), invert: false, minSize: 3 }

/** The time this thread spent computing, best of a few, so that a busy machine does not count against the code. */
function fastestMs(run: () => unknown): number {
  const times = Array.from({ length: ROUNDS }, () => {
    const before = process.threadCpuUsage()
    run()
    const { user, system } = process.threadCpuUsage(before)
    return (user + system) / 1000
  })
  return Math.min(...times)
}

describe('a 2000 x 2000 scan', PATIENT, () => {
  test('is thresholded, thinned and traced within a second', () => {
    const run = (): unknown => traceCenterline(scan, { ...options, threshold: autoThreshold(scan) })
    expect(fastestMs(run)).toBeLessThan(LIMIT_MS)
  })

  test('is not much slower when the threshold is so high that the grain of the paper turns to ink', () => {
    const run = (): unknown => traceCenterline(scan, { ...options, threshold: 205 })
    expect(fastestMs(run)).toBeLessThan(1.5 * LIMIT_MS)
  })

  test('is outlined within a second', () => {
    expect(fastestMs(() => traceOutline(scan, options))).toBeLessThan(LIMIT_MS)
  })

  test('is hatched within a second', () => {
    const placement = { scale: 0.34, rotationDeg: 0, centerX: 90, centerY: 82 }
    expect(fastestMs(() => hatchTone(scan, placement, { angleDeg: 45, spacing: 0.4 }, false))).toBeLessThan(LIMIT_MS)
  })

  test('is traced as faithfully as a small one', () => {
    const lines = tracedLines(traceCenterline(scan, options))
    for (const [i, cell] of cells.slice(0, 4).entries()) {
      const [left, right] = [i * CELL, (i + 1) * CELL]
      const found = lines.filter(([{ x, y }]) => x > left && x < right && y < CELL)
      expect(largestGap(found, paintedPaths(cell))).toBeLessThan(0.8)
      expect(largestGap(paintedPaths(cell), found)).toBeLessThan(0.8)
    }
  })
})

test('a photo of 12 megapixels is reduced within a second', PATIENT, () => {
  const photo = blankPage(4000, 3000, 90)
  expect(fastestMs(() => limitSize(photo))).toBeLessThan(LIMIT_MS)
})
