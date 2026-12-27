import { describe, expect, test } from 'vitest'
import type { GrayImage, Point } from '../../core/types'
import { traceCenterline } from './centerline'
import type { TraceOptions } from './ink'
import {
  addGrain,
  at,
  blankPage,
  circle,
  distance,
  distanceToPaths,
  drawLines,
  largestGap,
  negative,
  paintedPaths,
  repaint,
  tracedLines,
} from './test-pictures'
import type { PaintedLine } from './test-pictures'
import { autoThreshold } from './threshold'

const OPTIONS: TraceOptions = { threshold: 128, invert: false, minSize: 3 }

const trace = (image: GrayImage, changes: Partial<TraceOptions> = {}): readonly (readonly Point[])[] =>
  tracedLines(traceCenterline(image, { ...OPTIONS, ...changes }))

const tracePainted = (lines: readonly PaintedLine[], size = 200): readonly (readonly Point[])[] =>
  trace(drawLines(blankPage(size, size), lines))

const CENTER = at(100.3, 99.6)

/** The end of an arm of the given length that leaves the centre at an angle. */
const spoke = (degrees: number, length: number): Point =>
  at(
    CENTER.x + length * Math.cos((degrees * Math.PI) / 180),
    CENTER.y + length * Math.sin((degrees * Math.PI) / 180),
  )

const endsOf = (line: readonly Point[]): readonly [Point, Point] => [line[0], line[line.length - 1]]

/** The one point where every line starts or ends. */
const meetingPoint = (lines: readonly (readonly Point[])[]): Point | undefined =>
  endsOf(lines[0]).find((point) => lines.every((line) => endsOf(line).some((end) => distance(end, point) === 0)))

describe('a drawn line', () => {
  const widths = [1.2, 2, 3, 5, 9, 16, 31]
  const angles = [0, 17, 45, 90, 118]

  test.each(widths.flatMap((width) => angles.map((angle) => [width, angle] as const)))(
    '%f pixels wide at %i degrees becomes one line down its middle',
    (width, angle) => {
      const line = { points: [spoke(angle, 70), spoke(angle + 180, 70)], radius: width / 2 }
      const traced = tracePainted([line])
      expect(traced).toHaveLength(1)
      expect(largestGap(traced, paintedPaths([line]))).toBeLessThan(0.35)
      expect(largestGap(paintedPaths([line]), traced)).toBeLessThan(0.75)
    },
  )

  test('comes back in millimetres, as an open line without a fill', () => {
    const line = { points: [at(20.5, 48.5), at(75.5, 48.5)], radius: 2 }
    const [shape, ...others] = traceCenterline(drawLines(blankPage(96, 96), [line]), OPTIONS)
    expect(others).toEqual([])
    expect(shape.fill).toBeNull()
    expect(shape.subPaths).toHaveLength(1)
    expect(shape.subPaths[0].closed).toBe(false)
    expect(shape.subPaths[0].start.x).toBeCloseTo((20.5 * 25.4) / 96, 1)
    expect(shape.subPaths[0].start.y).toBeCloseTo((48.5 * 25.4) / 96, 1)
    expect(shape.subPaths[0].segments.every(({ kind }) => kind === 'line')).toBe(true)
  })

  test('needs only a few points when it is straight', () => {
    const [line] = tracePainted([{ points: [at(20, 31), at(180, 77)], radius: 2.5 }])
    expect(line.length).toBeLessThan(12)
  })
})

describe('a curve', () => {
  test.each([
    [8, 1],
    [15, 2],
    [40, 1.5],
    [60, 6],
  ])('of radius %i drawn with half-width %f becomes one closed loop', (radius, halfWidth) => {
    const ring = { points: circle(CENTER, radius), radius: halfWidth, closed: true }
    const shapes = traceCenterline(drawLines(blankPage(200, 200), [ring]), OPTIONS)
    expect(shapes).toHaveLength(1)
    expect(shapes[0].subPaths[0].closed).toBe(true)
    const traced = tracedLines(shapes)
    expect(largestGap(traced, paintedPaths([ring]))).toBeLessThan(0.3)
    expect(largestGap(paintedPaths([ring]), traced)).toBeLessThan(0.3)
  })

  test('that winds is followed closely', () => {
    const wave = Array.from({ length: 161 }, (_, i) => at(20 + i, 100 + 30 * Math.sin(i / 12)))
    const line = { points: wave, radius: 2 }
    const traced = tracePainted([line])
    expect(traced).toHaveLength(1)
    expect(largestGap(traced, paintedPaths([line]))).toBeLessThan(0.4)
  })
})

describe('lines that meet', () => {
  test.each([90, 75, 60, 45, 35])('and cross at %i degrees come out as four arms from one point', (angle) => {
    const lines = [
      { points: [spoke(10, 80), spoke(190, 80)], radius: 2.5 },
      { points: [spoke(10 + angle, 80), spoke(190 + angle, 80)], radius: 2.5 },
    ]
    const traced = tracePainted(lines)
    expect(traced).toHaveLength(4)
    const crossing = meetingPoint(traced)
    expect(crossing).toBeDefined()
    expect(distance(crossing as Point, CENTER)).toBeLessThan(0.6)
    expect(largestGap(traced, paintedPaths(lines))).toBeLessThan(0.6)
    expect(largestGap(paintedPaths(lines), traced)).toBeLessThan(0.75)
  })

  test.each([1, 2.5, 6])('in a T keep the bar straight (half-width %f)', (radius) => {
    const lines = [
      { points: [at(20, 60), at(180, 60)], radius },
      { points: [at(100, 60), at(100, 170)], radius },
    ]
    const traced = tracePainted(lines)
    expect(traced).toHaveLength(3)
    expect(meetingPoint(traced)).toBeDefined()
    expect(largestGap(traced, paintedPaths(lines))).toBeLessThan(0.4)
  })

  test('in a star share one point', () => {
    const lines = [0, 60, 120].map((angle) => ({ points: [spoke(angle, 70), spoke(angle + 180, 70)], radius: 2 }))
    const traced = tracePainted(lines)
    expect(traced).toHaveLength(6)
    expect(meetingPoint(traced)).toBeDefined()
    expect(largestGap(traced, paintedPaths(lines))).toBeLessThan(0.5)
  })

  test.each([1.5, 3])('and fan out from one point really start there (half-width %f)', (radius) => {
    const start = at(30.4, 169.7)
    const lines = [4, 21, 35, 47, 61, 77].map((degrees) => {
      const angle = (-degrees * Math.PI) / 180
      return { points: [start, at(start.x + 150 * Math.cos(angle), start.y + 150 * Math.sin(angle))], radius }
    })
    const traced = tracePainted(lines)
    expect(traced).toHaveLength(6)
    expect(distance(meetingPoint(traced) as Point, start)).toBeLessThan(1)
    expect(largestGap(traced, paintedPaths(lines))).toBeLessThan(0.6)
  })

  test('at the corners of a drawn grid keep it square', () => {
    const steps = [40, 70, 100, 130, 160]
    const lines = steps.flatMap((step) => [
      { points: [at(step, 20), at(step, 180)], radius: 2 },
      { points: [at(20, step), at(180, step)], radius: 2 },
    ])
    const traced = tracePainted(lines)
    expect(traced).toHaveLength(2 * 5 * 6)
    expect(largestGap(traced, paintedPaths(lines))).toBeLessThan(0.4)
  })
})

describe('corners', () => {
  test.each([1.5, 3, 7])('of a square stay sharp (half-width %f)', (radius) => {
    const corners = [at(50, 50), at(150, 50), at(150, 150), at(50, 150)]
    const traced = tracePainted([{ points: corners, radius, closed: true }])
    expect(traced).toHaveLength(1)
    const misses = corners.map((corner) => distanceToPaths(corner, traced))
    expect(Math.max(...misses)).toBeLessThan(0.75)
  })

  test('of a zigzag stay sharp', () => {
    const zigzag = { points: [at(20, 150), at(60, 50), at(100, 150), at(140, 50), at(180, 150)], radius: 3 }
    const traced = tracePainted([zigzag])
    expect(largestGap(paintedPaths([zigzag]), traced)).toBeLessThan(1)
    expect(largestGap(traced, paintedPaths([zigzag]))).toBeLessThan(1)
  })
})

describe('blobs and flaws', () => {
  test('a small round blob becomes a dot at its centre', () => {
    const shapes = traceCenterline(drawLines(blankPage(60, 60), [{ points: [at(31.3, 24.8)], radius: 4 }]), OPTIONS)
    expect(shapes).toHaveLength(1)
    expect(shapes[0].subPaths[0].segments).toEqual([])
    expect(shapes[0].subPaths[0].closed).toBe(false)
    expect(distance(tracedLines(shapes)[0][0], at(31.3, 24.8))).toBeLessThan(0.3)
  })

  test('specks smaller than the limit are dropped, larger marks stay', () => {
    const marks = [
      { points: [at(20, 20)], radius: 1 },
      { points: [at(50, 20)], radius: 3 },
      { points: [at(20, 50), at(50, 50)], radius: 0.6 },
    ]
    const page = drawLines(blankPage(70, 70), marks)
    expect(trace(page, { minSize: 0 })).toHaveLength(3)
    expect(trace(page, { minSize: 4 })).toHaveLength(2)
    expect(trace(page, { minSize: 12 })).toHaveLength(1)
  })

  test.each([60, 128, 200])('the size of a speck is what is ink in the picture itself, also with the threshold at %i', (threshold) => {
    for (const edge of [255, 150, 100]) {
      // Five pixels of ink with a grey edge around them, which is ink as well when it is darker than the threshold.
      const page = repaint(blankPage(100, 100), (paper, x, y) => {
        const fromMiddle = Math.max(Math.abs(x - 50), Math.abs(y - 50))
        if (fromMiddle > 3) return paper
        return fromMiddle > 2 ? edge : 0
      })
      const across = edge < threshold ? 7 : 5
      expect(trace(page, { threshold, minSize: across - 1 }), `edge ${edge}, one less`).toHaveLength(1)
      expect(trace(page, { threshold, minSize: across }), `edge ${edge}, its size`).toEqual([])
    }
  })

  test('specks of exactly the limit are dropped, one pixel more is a mark', () => {
    const withSquare = (side: number): GrayImage => repaint(blankPage(40, 40), (value, x, y) => (x >= 9 && x < 9 + side && y >= 9 && y < 9 + side ? 0 : value))
    for (const side of [1, 2, 4, 9]) {
      expect(trace(withSquare(side), { minSize: side }), `speck of ${side}`).toEqual([])
      expect(trace(withSquare(side + 1), { minSize: side }), `mark of ${side + 1}`).toHaveLength(1)
    }
  })

  test('a rough edge does not grow hairs', () => {
    const line = { points: [at(20, 40), at(180, 160)], radius: 5 }
    const rough = addGrain(drawLines(blankPage(200, 200), [line]), 110, 5)
    const traced = trace(rough)
    expect(traced).toHaveLength(1)
    expect(largestGap(traced, paintedPaths([line]))).toBeLessThan(1)
  })

  test('pinholes in a thick line do not split it', () => {
    const line = { points: [at(20, 100), at(180, 100)], radius: 6 }
    const solid = drawLines(blankPage(200, 200), [line])
    const flawed = repaint(solid, (value, x, y) => (x % 23 === 0 && y === 97 + (x % 7) ? 255 : value))
    const traced = trace(flawed)
    expect(traced).toHaveLength(1)
    expect(largestGap(traced, paintedPaths([line]))).toBeLessThan(0.6)
  })

  test('a loop as small as the pen allows stays a loop', () => {
    const ring = { points: circle(CENTER, 5), radius: 2, closed: true }
    const shapes = traceCenterline(drawLines(blankPage(200, 200), [ring]), OPTIONS)
    expect(shapes[0].subPaths[0].closed).toBe(true)
  })
})

describe('a scan', () => {
  const drawing: readonly PaintedLine[] = [
    { points: circle(at(150, 150), 70), radius: 2.2, closed: true },
    { points: [at(40, 260), at(150, 60), at(260, 260)], radius: 2.2 },
    { points: [at(60, 200), at(240, 200)], radius: 2.2 },
  ]

  test('with grain and an uneven background gives the clean lines', () => {
    const paper = repaint(blankPage(300, 300), (_value, x, y) => 235 - 0.15 * x - 0.1 * y)
    const scan = addGrain(drawLines(paper, drawing, 50), 14, 6)
    const traced = trace(scan, { threshold: autoThreshold(scan) })
    expect(largestGap(traced, paintedPaths(drawing))).toBeLessThan(1)
    expect(largestGap(paintedPaths(drawing), traced)).toBeLessThan(1)
  })

  test('of light lines on a dark ground works with invert', () => {
    const page = drawLines(blankPage(300, 300), drawing)
    const plain = trace(page)
    const inverted = trace(negative(page), { invert: true, threshold: 128 })
    expect(inverted).toHaveLength(plain.length)
    expect(largestGap(inverted, plain)).toBeLessThan(0.1)
  })
})

describe('a texture finer than any pen', () => {
  test('counts as the grey it stands for, and the drawing beside it stays where it is', () => {
    const bar = { points: [at(600, 100), at(600, 600)], radius: 10 }
    const dithered = repaint(drawLines(blankPage(701, 700), [bar]), (value, x, y) => {
      return x < 500 && (x + y) % 2 === 0 ? 0 : value
    })
    const traced = trace(dithered, { threshold: 100 })
    expect(traced).toHaveLength(1)
    expect(largestGap(traced, paintedPaths([bar]))).toBeLessThan(1)
    expect(largestGap(paintedPaths([bar]), traced)).toBeLessThan(1)
  })

  // Half of 701 is not a whole number of pixels, and across the picture the difference used to add up.
  test.each([
    ['wide', 701, 650],
    ['tall', 650, 701],
    ['odd both ways', 701, 699],
  ])('does not stretch a picture whose sides are odd: %s', (_name, width, height) => {
    const corner = { points: [at(width - 20, 60), at(width - 20, height - 20), at(520, height - 20)], radius: 6 }
    const dithered = repaint(drawLines(blankPage(width, height), [corner]), (value, x, y) => (x < 500 && (x + y) % 2 === 0 ? 0 : value))
    const traced = trace(dithered, { threshold: 100 })
    expect(traced).toHaveLength(1)
    // Traced at half its size, so the edges are only half as sure as usual.
    expect(largestGap(paintedPaths([corner]), traced)).toBeLessThan(0.4)
  })
})

describe('edge cases', () => {
  test('an empty page has no lines', () => {
    expect(trace(blankPage(40, 30))).toEqual([])
  })

  test.each([
    [1, 1],
    [1, 40],
    [40, 1],
    [2, 2],
    [30, 30],
  ])('a solid %i x %i picture stays inside its bounds', (width, height) => {
    const points = trace(blankPage(width, height, 0), { minSize: 0 }).flat()
    expect(points.length).toBeGreaterThan(0)
    for (const { x, y } of points) {
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThanOrEqual(width)
      expect(y).toBeGreaterThanOrEqual(0)
      expect(y).toBeLessThanOrEqual(height)
    }
  })

  test('the same picture gives the same lines and is left untouched', () => {
    const page = addGrain(drawLines(blankPage(80, 80), [{ points: [at(10, 10), at(70, 60)], radius: 3 }]), 60, 7)
    const before = page.data.slice()
    expect(traceCenterline(page, OPTIONS)).toEqual(traceCenterline(page, OPTIONS))
    expect(page.data).toEqual(before)
  })

  test('a threshold that is not a number is refused', () => {
    expect(() => trace(blankPage(4, 4), { threshold: Number.NaN })).toThrow(RangeError)
  })
})
