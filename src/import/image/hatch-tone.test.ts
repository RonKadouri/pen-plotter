import { describe, expect, test } from 'vitest'
import type { GrayImage, HatchOptions, Placement, Point, Stroke } from '../../core/types'
import { createPlacement, placedBounds } from '../../geometry/placement'
import { imageBounds, MM_PER_PIXEL } from './gray'
import { hatchTone } from './hatch-tone'
import { addGrain, at, blankPage, distance, negative, repaint } from './test-pictures'

const PLACEMENT: Placement = { scale: 1, rotationDeg: 0, centerX: 90, centerY: 80 }
const HATCH: HatchOptions = { angleDeg: 0, spacing: 0.4 }
/** 26.46 mm on paper at scale 1. */
const SIDE = 100

const directionOf = (angleDeg: number): Point => {
  const angle = (angleDeg * Math.PI) / 180
  return at(Math.cos(angle), Math.sin(angle))
}
const dot = (a: Point, b: Point): number => a.x * b.x + a.y * b.y

/** How far each line lies from the first one, measured across them. */
function offsets(strokes: readonly Stroke[], angleDeg: number): readonly number[] {
  const along = directionOf(angleDeg)
  const heights = strokes.map(({ points }) => dot(points[0], at(-along.y, along.x)))
  const lowest = Math.min(...heights)
  return [...new Set(heights.map((height) => Number((height - lowest).toFixed(6))))].toSorted((a, b) => a - b)
}

const lengthOf = ({ points }: Stroke): number => distance(points[0], points[1])
const totalLength = (strokes: readonly Stroke[]): number => strokes.reduce((sum, stroke) => sum + lengthOf(stroke), 0)

/** Black where `isInk` says so, given the middle of a pixel. */
const painted = (width: number, height: number, isInk: (x: number, y: number) => boolean): GrayImage =>
  repaint(blankPage(width, height), (_, x, y) => (isInk(x + 0.5, y + 0.5) ? 0 : 255))

interface Changes {
  readonly hatch?: Partial<HatchOptions>
  readonly placement?: Partial<Placement>
  readonly invert?: boolean
}

const hatched = (image: GrayImage, { hatch, placement, invert = false }: Changes = {}): readonly Stroke[] =>
  hatchTone(image, { ...PLACEMENT, ...placement }, { ...HATCH, ...hatch }, invert)

describe('hatchTone', () => {
  test('covers black with lines one spacing apart, from edge to edge', () => {
    const strokes = hatched(blankPage(SIDE, SIDE, 0))
    const side = SIDE * MM_PER_PIXEL
    expect(strokes).toHaveLength(2 * Math.floor(side / 2 / 0.4) + 1)
    offsets(strokes, 0).forEach((offset, i) => expect(offset).toBeCloseTo(i * 0.4, 6))
    for (const stroke of strokes) {
      expect(stroke).toMatchObject({ closed: false, pen: 0 })
      expect(stroke.points).toHaveLength(2)
      expect(stroke.points[0].x).toBeCloseTo(90 - side / 2, 6)
      expect(stroke.points[1].x).toBeCloseTo(90 + side / 2, 6)
    }
  })

  test.each([
    ['mid grey', 128, 2],
    ['light grey', 191, 4],
    ['very light grey', 223, 8],
  ])('draws %s with fewer lines, evenly spread', (_name, grey, every) => {
    const found = offsets(hatched(blankPage(SIDE, SIDE, grey)), 0)
    expect(found.length).toBeGreaterThan(2)
    found.forEach((offset, i) => expect(offset).toBeCloseTo(i * every * 0.4, 6))
  })

  test('leaves white alone, and the almost white of a compressed photo', () => {
    expect(hatched(blankPage(SIDE, SIDE))).toEqual([])
    expect(hatched(blankPage(SIDE, SIDE, 245))).toEqual([])
  })

  test('carries a soft ramp by the number of lines', () => {
    const ramp = repaint(blankPage(400, 200), (_, x) => (255 * (x + 0.5)) / 400)
    const strokes = hatched(ramp, { hatch: { angleDeg: 90 } })
    const [left, width] = [90 - 200 * MM_PER_PIXEL, 400 * MM_PER_PIXEL]
    const bands = 8
    for (let band = 0; band < bands; band++) {
      const isInBand = ({ points }: Stroke): boolean => Math.floor(((points[0].x - left) / width) * bands) === band
      const area = (width / bands) * 200 * MM_PER_PIXEL
      const coverage = (totalLength(strokes.filter(isInBand)) * 0.4) / area
      expect(Math.abs(coverage - (1 - (band + 0.5) / bands))).toBeLessThan(0.1)
    }
  })

  test.each([
    { angleDeg: 0, rotationDeg: 0, scale: 1, spacing: 0.4 },
    { angleDeg: 45, rotationDeg: 0, scale: 0.5, spacing: 0.4 },
    { angleDeg: 45, rotationDeg: 30, scale: 2, spacing: 0.7 },
    { angleDeg: -20, rotationDeg: 200, scale: 3.3, spacing: 1.5 },
    { angleDeg: 90, rotationDeg: 90, scale: 7, spacing: 0.4 },
  ])('keeps angle and spacing true on paper: %o', ({ angleDeg, rotationDeg, scale, spacing }) => {
    const image = blankPage(120, 80, 0)
    const strokes = hatched(image, { hatch: { angleDeg, spacing }, placement: { rotationDeg, scale } })
    offsets(strokes, angleDeg).forEach((offset, i) => expect(offset).toBeCloseTo(i * spacing, 5))
    for (const { points } of strokes) {
      const length = distance(points[0], points[1])
      const along = at((points[1].x - points[0].x) / length, (points[1].y - points[0].y) / length)
      expect(distance(along, directionOf(angleDeg))).toBeLessThan(1e-6)
    }
    // Lines this close together cover the whole picture, whichever way it lies.
    const box = imageBounds(image)
    expect((totalLength(strokes) * spacing) / (box.maxX * box.maxY * scale ** 2)).toBeCloseTo(1, 1)
    const bounds = placedBounds(box, { ...PLACEMENT, rotationDeg, scale })
    for (const { x, y } of strokes.flatMap(({ points }) => points)) {
      expect(x).toBeGreaterThanOrEqual(bounds.minX - 1e-6)
      expect(x).toBeLessThanOrEqual(bounds.maxX + 1e-6)
      expect(y).toBeGreaterThanOrEqual(bounds.minY - 1e-6)
      expect(y).toBeLessThanOrEqual(bounds.maxY + 1e-6)
    }
  })

  test.each([0, 90, 137])('draws the dark parts where they are, turned by %f degrees', (rotationDeg) => {
    const isInk = (x: number, y: number): boolean => x > 20 && x < 70 && y > 10 && y < 40
    const placement = { ...PLACEMENT, rotationDeg, scale: 1.5 }
    const image = painted(120, 90, isInk)
    const { toDrawing } = createPlacement(imageBounds(image), placement)
    const strokes = hatched(image, { placement, hatch: { angleDeg: 20 } })
    expect((totalLength(strokes) * 0.4) / (50 * 30 * (MM_PER_PIXEL * 1.5) ** 2)).toBeCloseTo(1, 1)
    for (const point of strokes.flatMap(({ points }) => points)) {
      const { x, y } = toDrawing(point)
      const [column, row] = [x / MM_PER_PIXEL, y / MM_PER_PIXEL]
      const beyond = Math.max(20 - column, column - 70, 10 - row, row - 40)
      expect(Math.abs(beyond) * MM_PER_PIXEL * 1.5).toBeLessThan(0.3)
    }
  })

  test('draws the light parts of a negative', () => {
    const image = painted(120, 90, (x, y) => x > 20 && x < 70 && y > 10 && y < 40)
    const plain = hatched(image)
    const inverted = hatched(negative(image), { invert: true })
    expect(inverted).toHaveLength(plain.length)
    plain.forEach(({ points }, i) => {
      points.forEach((point, end) => expect(distance(point, inverted[i].points[end])).toBeLessThan(0.01))
    })
  })

  test('draws whole lines through grain', () => {
    const page = blankPage(600, 400, 159)
    const placement = { scale: 0.1 / MM_PER_PIXEL }
    const clean = hatched(page, { placement })
    expect(clean.length).toBeGreaterThan(30)
    expect(hatched(addGrain(page, 20, 4), { placement })).toEqual(clean)
  })

  test('bridges narrow gaps and leaves out short pieces', () => {
    const placement = { scale: 0.1 / MM_PER_PIXEL }
    const withGap = (mm: number): GrayImage => painted(300, 300, (x) => Math.abs(x - 150) > (mm / 2) * 10)
    const lines = hatched(blankPage(300, 300, 0), { placement }).length
    expect(hatched(withGap(0.6), { placement })).toHaveLength(lines)
    expect(hatched(withGap(1.5), { placement })).toHaveLength(2 * lines)
    expect(hatched(negative(withGap(0.6)), { placement })).toEqual([])
    expect(hatched(negative(withGap(1.5)), { placement })).toHaveLength(lines)
  })

  test('copes with a picture of a single pixel, enlarged or not', () => {
    expect(hatched(blankPage(1, 1, 0))).toEqual([])
    const enlarged = hatched(blankPage(1, 1, 0), { placement: { scale: 40 } })
    expect((totalLength(enlarged) * 0.4) / (40 * MM_PER_PIXEL) ** 2).toBeCloseTo(1, 1)
  })

  test('leaves its input untouched', () => {
    const image = painted(50, 50, (x, y) => x > y)
    const before = image.data.slice()
    hatched(image)
    expect(image.data).toEqual(before)
  })

  test.each([
    { hatch: { spacing: 0 } },
    { hatch: { spacing: Number.NaN } },
    { hatch: { spacing: 0.01 } },
    { hatch: { spacing: Infinity } },
    { hatch: { angleDeg: Number.NaN } },
    { placement: { scale: 0 } },
    { placement: { scale: -1 } },
    { placement: { scale: Infinity } },
    { placement: { rotationDeg: Number.NaN } },
    { placement: { centerX: Infinity } },
    { placement: { centerY: Number.NaN } },
  ])('refuses %o', (changes) => {
    expect(() => hatched(blankPage(10, 10, 0), changes)).toThrow(RangeError)
  })
})
