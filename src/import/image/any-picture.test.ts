import { describe, expect, test } from 'vitest'
import type { GrayImage, Point, Shape } from '../../core/types'
import { placedBounds } from '../../geometry/placement'
import { traceCenterline } from './centerline'
import { doubleSize, imageBounds } from './gray'
import { hatchTone } from './hatch-tone'
import type { InkField, TraceOptions } from './ink'
import { cleanInk, eraseSpecks, inkField } from './ink'
import { traceOutline } from './outline'
import {
  addGrain,
  alongPath,
  at,
  blankPage,
  circle,
  distance,
  drawLines,
  noiseSource,
  repaint,
  tracedLines,
} from './test-pictures'
import { autoThreshold } from './threshold'

/** Pictures nobody would trace on purpose, and settings nobody would choose. What comes out must still be drawable. */
const PICTURES = 330
const KINDS = 6

interface Trial {
  readonly name: string
  readonly page: GrayImage
  readonly options: TraceOptions
}

const randomTrials = Array.from({ length: PICTURES }, (_, seed): Trial => {
  const noise = noiseSource(seed)
  const between = (low: number, high: number): number => low + ((high - low) * (noise() + 1)) / 2
  const pick = <T>(choices: readonly T[]): T => choices[Math.floor(between(0, choices.length - 1e-9))]
  const page = pictureOf(seed % KINDS, between)
  const threshold = pick([autoThreshold(page), autoThreshold(page), 0, 1, 127.5, 255])
  const options = { threshold, invert: noise() > 0, minSize: pick([0, 0, 3, 1000, Infinity]) }
  return { name: `${seed}: ${page.width} x ${page.height}, ${JSON.stringify(options)}`, page, options }
})

function pictureOf(kind: number, between: (low: number, high: number) => number): GrayImage {
  const [width, height] = [Math.ceil(between(0, 60)), Math.ceil(between(0, 60))]
  const page = blankPage(width, height)
  const [size, radius] = [Math.ceil(between(0, 5)), between(0.4, 7)]
  const somewhere = (): Point => at(between(-10, width + 10), between(-10, height + 10))
  const lines = [2, 3, 4, 1].map((count) => ({ points: Array.from({ length: count }, somewhere), radius }))
  const rings = [between(2, 30), between(2, 30)].map((r) => ({ points: circle(somewhere(), r, 60), radius, closed: true }))
  switch (kind) {
    case 0:
      return repaint(page, (_, x, y) => ((Math.floor(x / size) + Math.floor(y / size)) % 2 === 0 ? 0 : 255))
    case 1:
      return repaint(page, (_, x) => (x % (2 * size) < size ? 0 : 255))
    case 2:
      return addGrain(blankPage(width, height, between(0, 255)), between(0, 200), size)
    case 3:
      return drawLines(page, lines)
    case 4:
      return drawLines(page, rings)
    default:
      return repaint(drawLines(page, [...lines, ...rings]), (value) => (value < 128 ? 0 : 255))
  }
}

/** Its loops are so small that smoothing could shrink them to nothing. */
const smallestChessboard: Trial = {
  name: 'smallest chessboard',
  page: repaint(blankPage(4, 4), (_, x, y) => ((x + y) % 2 === 0 ? 255 : 0)),
  options: { threshold: 128, invert: false, minSize: 0 },
}
const trials = [...randomTrials, smallestChessboard]

const isInside = ({ x, y }: Point, { width, height }: GrayImage): boolean => {
  const slack = 1e-9
  return x >= -slack && y >= -slack && x <= width + slack && y <= height + slack
}

/** Names of the trials whose lines leave the picture, stand still or are not numbers at all. */
const undrawable = (trace: (page: GrayImage, options: TraceOptions) => readonly Shape[]): readonly string[] =>
  trials
    .filter(({ page, options }) =>
      tracedLines(trace(page, options)).some(
        (line) =>
          !line.every((point) => isInside(point, page)) || line.slice(1).some((point, i) => distance(point, line[i]) < 1e-9),
      ),
    )
    .map(({ name }) => name)

/** The ink as the centre lines see it: without specks, at twice the size and with flaws filled. */
const inkOfTrial = ({ page, options }: Trial): InkField => cleanInk(inkField(doubleSize(eraseSpecks(page, options)), options), 0)

/** A pixel or so beside a line nobody sees anything. Counted in cells, which are half a pixel. */
const NEARBY = [-3, -2, -1, 0, 1, 2, 3]

function isNearInk({ x, y }: Point, { stride, values }: InkField): boolean {
  const cell = (Math.floor(2 * y) + 1) * stride + Math.floor(2 * x) + 1
  return NEARBY.some((rows) => NEARBY.some((columns) => values[cell + rows * stride + columns] > 0))
}

describe('whatever the picture', () => {
  test('centre lines stay inside it and never stand still', () => {
    expect(undrawable(traceCenterline)).toEqual([])
  })

  test('centre lines never cross bare paper', () => {
    const strays = trials.filter((trial) => {
      const ink = inkOfTrial(trial)
      const lines = tracedLines(traceCenterline(trial.page, trial.options))
      return lines.flatMap(alongPath).some((point) => !isNearInk(point, ink))
    })
    expect(strays.map(({ name }) => name)).toEqual([])
  })

  test('outlines stay inside it and never stand still', () => {
    expect(undrawable(traceOutline)).toEqual([])
  })

  test('only lines with at least three points are closed', () => {
    const subPaths = trials
      .flatMap(({ page, options }) => [...traceCenterline(page, options), ...traceOutline(page, options)])
      .flatMap((shape) => shape.subPaths)
    expect(subPaths.some(({ closed }) => closed)).toBe(true)
    expect(subPaths.filter(({ closed, segments }) => closed && segments.length < 2)).toEqual([])
  })

  test('hatching stays on its place on the paper', () => {
    const placement = { scale: 1.7, rotationDeg: 30, centerX: 80, centerY: 90 }
    for (const { name, page, options } of trials) {
      const { minX, minY, maxX, maxY } = placedBounds(imageBounds(page), placement)
      const points = hatchTone(page, placement, { angleDeg: 20, spacing: 0.6 }, options.invert).flatMap((line) => line.points)
      const strays = points.filter(({ x, y }) => !(x > minX - 1e-9 && x < maxX + 1e-9 && y > minY - 1e-9 && y < maxY + 1e-9))
      expect(strays, name).toEqual([])
    }
  })
})
