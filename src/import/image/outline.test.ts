import { describe, expect, test } from 'vitest'
import type { GrayImage, Point } from '../../core/types'
import type { TraceOptions } from './ink'
import { traceOutline } from './outline'
import { at, blankPage, circle, distance, drawLines, negative, noiseSource, repaint, tracedLines } from './test-pictures'

const OPTIONS: TraceOptions = { threshold: 128, invert: false, minSize: 0 }

/** The contours in pixels, without repeating the first point. */
const contoursOf = (image: GrayImage, changes: Partial<TraceOptions> = {}): readonly (readonly Point[])[] =>
  tracedLines(traceOutline(image, { ...OPTIONS, ...changes })).map((contour) => contour.slice(0, -1))

/** Positive when the contour runs clockwise on the screen. */
const signedArea = (contour: readonly Point[]): number =>
  contour.reduce((sum, { x, y }, i) => {
    const next = contour[(i + 1) % contour.length]
    return sum + (x * next.y - next.x * y) / 2
  }, 0)

const inkedArea = (contours: readonly (readonly Point[])[]): number =>
  Math.abs(contours.reduce((sum, contour) => sum + signedArea(contour), 0))

/** Rows of characters, `#` for black. */
const pixels = (...rows: readonly string[]): GrayImage => ({
  width: rows[0].length,
  height: rows.length,
  data: Uint8Array.from(rows.join(''), (mark) => (mark === '#' ? 0 : 255)),
})

const disc = (center: Point, radius: number, size = 100): GrayImage =>
  drawLines(blankPage(size, size), [{ points: [center], radius }])

describe('traceOutline', () => {
  test.each([1.5, 4, 20, 45])('follows the edge of a disc of radius %f closely', (radius) => {
    const center = at(50.3, 49.6)
    const [contour, ...others] = contoursOf(disc(center, radius))
    expect(others).toEqual([])
    const misses = contour.map((point) => Math.abs(distance(point, center) - radius))
    expect(Math.max(...misses)).toBeLessThan(0.12)
  })

  test('gives one shape with all contours, in millimetres, closed and filled so that holes stay open', () => {
    const ring = drawLines(blankPage(96, 96), [{ points: circle(at(48, 48), 30), radius: 6, closed: true }])
    const shapes = traceOutline(ring, OPTIONS)
    expect(shapes).toHaveLength(1)
    expect(shapes[0].fill).toBe('evenodd')
    expect(shapes[0].subPaths).toHaveLength(2)
    expect(shapes[0].subPaths.every(({ closed }) => closed)).toBe(true)
    const radii = shapes[0].subPaths.map(({ start }) => distance(start, at(12.7, 12.7))).toSorted((a, b) => a - b)
    expect(radii[0]).toBeCloseTo((24 * 25.4) / 96, 1)
    expect(radii[1]).toBeCloseTo((36 * 25.4) / 96, 1)
  })

  test('runs the other way around a hole, so the inked area adds up', () => {
    const ring = drawLines(blankPage(100, 100), [{ points: circle(at(50, 50), 30, 360), radius: 6, closed: true }])
    expect(inkedArea(contoursOf(ring)) / (Math.PI * (36 ** 2 - 24 ** 2))).toBeCloseTo(1, 2)
  })

  test('places an edge by its grey, not by whole pixels', () => {
    const page = drawLines(blankPage(40, 40), [{ points: [at(-20, 12.8), at(60, 12.8)], radius: 5.5 }])
    const heights = contoursOf(page).flat().map(({ y }) => y)
    // Halfway grey between two pixels is off by up to 0.086 when the edge covers one of them in part.
    expect(Math.abs(Math.min(...heights) - 7.3)).toBeLessThan(0.09)
    expect(Math.abs(Math.max(...heights) - 18.3)).toBeLessThan(0.09)
  })

  test('closes a shape that runs off the picture squarely along its border', () => {
    const band = drawLines(blankPage(40, 40), [{ points: [at(-20, 12.5), at(60, 12.5)], radius: 5.5 }])
    const [corners, ...others] = contoursOf(band)
    expect(others).toEqual([])
    expect(corners).toHaveLength(4)
    for (const corner of [at(0, 7), at(40, 7), at(40, 18), at(0, 18)]) {
      expect(Math.min(...corners.map((point) => distance(point, corner)))).toBeLessThan(0.01)
    }
  })

  test('gives ink and paper the same edge, so together they fill the picture', () => {
    const noise = noiseSource(5)
    const clouds = repaint(blankPage(37, 23), () => 128 + 127 * noise())
    const ink = inkedArea(contoursOf(clouds, { threshold: 121 }))
    const paper = inkedArea(contoursOf(clouds, { threshold: 121, invert: true }))
    expect(ink).toBeGreaterThan(200)
    expect(paper).toBeGreaterThan(200)
    expect(Math.abs(ink + paper - 37 * 23)).toBeLessThan(3)
  })

  test('gives a solid picture four square corners', () => {
    const [corners, ...others] = contoursOf(blankPage(30, 20, 0))
    expect(others).toEqual([])
    expect(corners).toHaveLength(4)
    for (const corner of [at(0, 0), at(30, 0), at(30, 20), at(0, 20)]) {
      expect(Math.min(...corners.map((point) => distance(point, corner)))).toBeLessThan(1e-9)
    }
  })

  test.each([
    [1, 1],
    [1, 9],
    [9, 1],
  ])('copes with a solid %i x %i picture', (width, height) => {
    expect(inkedArea(contoursOf(blankPage(width, height, 0)))).toBeCloseTo(width * height, 6)
  })

  test('lets the greys decide whether pixels that touch at a corner belong together', () => {
    const board = pixels('#.#.', '.#.#', '#.#.', '.#.#')
    expect(contoursOf(board, { threshold: 100 })).toHaveLength(8)
    const joined = contoursOf(board, { threshold: 200 })
    // One line around all of the ink and one around each of the two white pixels inside it.
    expect(joined).toHaveLength(3)
    expect(joined.filter((contour) => signedArea(contour) > 0)).toHaveLength(2)
  })

  test('drops contours smaller than the limit, specks and pinholes alike', () => {
    const page = drawLines(blankPage(80, 80), [
      { points: [at(30, 40)], radius: 20 },
      { points: [at(70, 10)], radius: 2 },
    ])
    const withHole = repaint(page, (value, x, y) => (x >= 28 && x < 31 && y >= 38 && y < 41 ? 255 : value))
    expect(contoursOf(withHole)).toHaveLength(3)
    expect(contoursOf(withHole, { minSize: 3.5 })).toHaveLength(2)
    expect(contoursOf(withHole, { minSize: 6 })).toHaveLength(1)
    expect(contoursOf(withHole, { minSize: 60 })).toEqual([])
  })

  test.each([40, 128, 200, 250])('drops specks of exactly the limit, counted in pixels whatever the threshold: %i', (threshold) => {
    const withSquare = (side: number, page = blankPage(20, 20)): GrayImage => repaint(page, (value, x, y) => (x >= 5 && x < 5 + side && y >= 5 && y < 5 + side ? 255 - value : value))
    for (const side of [1, 2, 4, 9]) {
      expect(contoursOf(withSquare(side), { threshold, minSize: side }), `speck of ${side}`).toEqual([])
      expect(contoursOf(withSquare(side + 1), { threshold, minSize: side }), `mark of ${side + 1}`).toHaveLength(1)
      const hole = (size: number): GrayImage => withSquare(size, blankPage(20, 20, 0))
      expect(contoursOf(hole(side), { threshold, minSize: side }), `pinhole of ${side}`).toHaveLength(1)
      expect(contoursOf(hole(side + 1), { threshold, minSize: side }), `hole of ${side + 1}`).toHaveLength(2)
    }
  })

  test('traces light shapes on a dark ground with invert', () => {
    const page = disc(at(50, 50), 20)
    const plain = inkedArea(contoursOf(page))
    expect(inkedArea(contoursOf(negative(page), { invert: true }))).toBeCloseTo(plain, 0)
  })

  test('needs few points for straight edges and keeps none twice', () => {
    const square = { points: [at(20, 20), at(80, 20), at(80, 80), at(20, 80)], radius: 4, closed: true }
    const page = drawLines(blankPage(100, 100), [square])
    for (const contour of contoursOf(page)) {
      expect(contour.length).toBeLessThan(60)
      expect(contour.every((point, i) => distance(point, contour[(i + 1) % contour.length]) > 0)).toBe(true)
    }
  })

  test('smooths the stairs of a black and white picture and keeps its corners', () => {
    const blackAndWhite = (page: GrayImage): GrayImage => repaint(page, (value) => (value < 128 ? 0 : 255))
    const center = at(50.3, 49.6)
    const [round] = contoursOf(blackAndWhite(disc(center, 30)))
    const misses = round.map((point) => Math.abs(distance(point, center) - 30))
    expect(Math.max(...misses)).toBeLessThan(0.6)
    // Between neighbours a stair turns by 45 degrees. This circle needs about 5.
    const headings = round.map((point, i) => {
      const next = round[(i + 1) % round.length]
      return Math.atan2(next.y - point.y, next.x - point.x)
    })
    const turns = headings.map((heading, i) => {
      const change = Math.abs(heading - headings[(i + 1) % headings.length])
      return Math.min(change, 2 * Math.PI - change)
    })
    expect(Math.max(...turns)).toBeLessThan(Math.PI / 6)

    const corners = [at(20, 20), at(70, 20), at(70, 50), at(20, 50)]
    const block = repaint(blankPage(100, 100), (_, x, y) => (x >= 20 && x < 70 && y >= 20 && y < 50 ? 0 : 255))
    const contours = contoursOf(block)
    expect(inkedArea(contours) / (50 * 30)).toBeCloseTo(1, 2)
    for (const corner of corners) {
      expect(Math.min(...contours[0].map((point) => distance(point, corner)))).toBeLessThan(1)
    }
  })

  test('keeps lines one pixel wide in a black and white picture', () => {
    const page = repaint(blankPage(60, 40), (_, x, y) => (y === 20 && x >= 10 && x < 50 ? 0 : 255))
    expect(inkedArea(contoursOf(page))).toBeGreaterThan(35)
    expect(inkedArea(contoursOf(page))).toBeLessThan(41)
  })

  test('has nothing to say about a blank page', () => {
    expect(traceOutline(blankPage(20, 20), OPTIONS)).toEqual([])
  })

  test('leaves the picture untouched and refuses a bad limit', () => {
    const page = disc(at(50, 50), 20)
    const before = page.data.slice()
    traceOutline(page, OPTIONS)
    expect(page.data).toEqual(before)
    expect(() => traceOutline(page, { ...OPTIONS, minSize: Number.NaN })).toThrow(RangeError)
    expect(() => traceOutline(page, { ...OPTIONS, minSize: -1 })).toThrow(RangeError)
  })
})
