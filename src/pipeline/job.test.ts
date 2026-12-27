// @vitest-environment jsdom
import { describe, expect, test } from 'vitest'
import { drawnLines, extentOf } from '../../e2e/penPath'
import { DEFAULT_PROFILE } from '../core/profile'
import { calibrationJob, processJob, sourceBounds } from './job'
import { A6, BED, jobFor, pictureSource, svgSource } from './testJobs'

const SQUARE = '<rect x="10" y="10" width="40" height="40"/>'
const NOTHING = svgSource(60, '<text x="5" y="20">only words</text>')
const FAR_AWAY = { ...BED, originX: 500 }

describe('sourceBounds', () => {
  test('goes around the ink of a drawing', () => {
    const bounds = sourceBounds(svgSource(60, SQUARE))
    expect(bounds?.minX).toBeCloseTo(10)
    expect(bounds?.maxY).toBeCloseTo(50)
  })

  test('goes around a whole picture, so a new threshold never moves the drawing', () => {
    const [empty, full] = [false, true].map((isInk) => sourceBounds(pictureSource(96, 48, () => isInk)))
    expect(empty).toEqual({ minX: 0, minY: 0, maxX: 25.4, maxY: 12.7 })
    expect(full).toEqual(empty)
  })

  test('is null when there is nothing to draw', () => {
    expect(sourceBounds(NOTHING)).toBeNull()
  })
})

describe('processJob', () => {
  test('writes a file that passes the checks and shows what it will draw', () => {
    const { gcode, toolpath, violations, clipped } = processJob(jobFor(svgSource(60, SQUARE)))
    expect(violations).toEqual([])
    expect(clipped).toBe(0)
    expect(gcode).toContain('; Drawing: test\n; Date: 2026-12-25\n')
    expect(toolpath.stats.strokes).toBe(1)
    expect(toolpath.stats.drawLength).toBeCloseTo(160, 1)
  })

  test('is an ordinary file whatever else its input carries: only the height test has rules of its own', () => {
    const input = { ...jobFor(svgSource(60, SQUARE)), isHeightTest: true, name: 'smuggled' }
    const { gcode, violations, toolpath } = processJob(input)
    expect(violations).toEqual([])
    expect(gcode).toContain('; Drawing: test\n')
    expect(toolpath.stats.strokes).toBe(1)
    const options = { dryRun: false, date: '2026-12-25', isHeightTest: true }
    expect(calibrationJob(A6, DEFAULT_PROFILE, options).violations).toEqual([])
    expect(calibrationJob(A6, DEFAULT_PROFILE, options)).toEqual(calibrationJob(A6, DEFAULT_PROFILE, { dryRun: false, date: '2026-12-25' }))
  })

  test('puts the drawing where the placement says', () => {
    const { gcode } = processJob(jobFor(svgSource(60, SQUARE), { paper: A6, placement: { scale: 2, rotationDeg: 0, centerX: 50, centerY: 60 } }))
    const { left, front, width, height } = extentOf(drawnLines(gcode))
    expect([width, height]).toEqual([expect.closeTo(80, 1), expect.closeTo(80, 1)])
    expect([left, front]).toEqual([expect.closeTo(A6.originX + 10, 1), expect.closeTo(A6.originY + 20, 1)])
  })

  test('fills solid shapes only when hatching is on', () => {
    const [plain, filled] = [null, { angleDeg: 0, spacing: 1 }].map((hatch) => processJob(jobFor(svgSource(60, SQUARE), { hatch })))
    expect(plain?.toolpath.stats.drawLength).toBeCloseTo(160, 1)
    // 39 lines of 40 mm inside the outline, and the steps between them.
    expect(filled?.toolpath.stats.drawLength).toBeGreaterThan(160 + 39 * 39)
    expect(filled?.violations).toEqual([])
  })

  test('cuts what the pen cannot reach, and counts the lines that lost ink', () => {
    const { gcode, violations, clipped } = processJob(jobFor(svgSource(60, SQUARE), { placement: { scale: 1, rotationDeg: 0, centerX: 0, centerY: 80 } }))
    expect(clipped).toBe(1)
    expect(violations).toEqual([])
    // The clips hold the sheet up to 10 mm from the edge of the bed.
    expect(extentOf(drawnLines(gcode)).left).toBeCloseTo(10, 1)
  })

  /** A circle around (30, 30) as drawing programs write it that know straight lines only, one element each. */
  const circleInPieces = (radius: number, count: number): string =>
    Array.from({ length: count }, (_, i) => {
      const [x1, y1, x2, y2] = [i, i + 1].flatMap((step) => [Math.cos, Math.sin].map((turn) => (30 + radius * turn((2 * Math.PI * step) / count)).toFixed(4)))
      return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="black"/>`
    }).join('')

  test.each([60, 320, 360, 1000, 4000])('draws a circle written as %i separate lines in one go, however short they are', (count) => {
    const { toolpath, dropped } = processJob(jobFor(svgSource(60, circleInPieces(10, count))))
    expect(toolpath.stats.strokes).toBe(1)
    expect(Math.abs(toolpath.stats.drawLength - 2 * Math.PI * 10)).toBeLessThan(0.3)
    expect(dropped).toBe(0)
  })

  test('leaves out what is still too short to see once lines are joined, and counts it', () => {
    const specks = Array.from({ length: 3 }, (_, i) => `<path d="M${10 + 5 * i} 20h.1l0 .05" stroke="black" fill="none"/>`).join('')
    const dot = '<path d="M40 40h0" stroke="black" stroke-linecap="round"/>'
    const { toolpath, dropped, clipped } = processJob(jobFor(svgSource(60, `${SQUARE}${specks}${dot}`)))
    expect({ strokes: toolpath.stats.strokes, dropped, clipped }).toEqual({ strokes: 2, dropped: 3, clipped: 0 })
  })

  test('draws nothing on a sheet out of reach', () => {
    const { toolpath, violations, clipped } = processJob(jobFor(svgSource(60, SQUARE), { paper: FAR_AWAY }))
    expect(toolpath.stats.strokes).toBe(0)
    expect(clipped).toBe(1)
    expect(violations).toEqual([])
  })

  test('still writes a sound file when there is nothing to draw', () => {
    const { toolpath, violations, clipped } = processJob(jobFor(NOTHING))
    expect(toolpath.stats).toMatchObject({ strokes: 0, drawLength: 0 })
    expect(clipped).toBe(0)
    expect(violations).toEqual([])
  })

  test('goes around the edge of a logo, and can fill it', () => {
    const disc = pictureSource(200, 200, (x, y) => Math.hypot(x - 99.5, y - 99.5) < 60)
    const trace = { mode: 'outline', threshold: 128, invert: false, minSize: 4 } as const
    const around = processJob(jobFor(disc, { trace })).toolpath.stats
    expect(around.strokes).toBe(1)
    expect(around.drawLength).toBeCloseTo((2 * Math.PI * 60 * 25.4) / 96, 0)
    expect(processJob(jobFor(disc, { trace, hatch: { angleDeg: 45, spacing: 0.4 } })).toolpath.stats.drawLength).toBeGreaterThan(10 * around.drawLength)
  })

  test('shades a photo with lines, as wide apart as the pen when nothing else is asked for', () => {
    const dark = pictureSource(200, 200, () => true)
    const trace = { mode: 'hatch', threshold: 128, invert: false, minSize: 4 } as const
    const [byDefault, wide] = [null, { angleDeg: 45, spacing: 0.8 }].map((hatch) => processJob(jobFor(dark, { trace, hatch })).toolpath.stats.drawLength)
    const area = ((200 * 25.4) / 96) ** 2
    expect(byDefault).toBeGreaterThan((0.95 * area) / DEFAULT_PROFILE.lineWidth)
    expect(byDefault).toBeLessThan((1.05 * area) / DEFAULT_PROFILE.lineWidth)
    expect(wide).toBeLessThan((byDefault ?? 0) * 0.55)
  })

  test('raises a dry run above the paper and changes nothing else', () => {
    const [real, dry] = [false, true].map((dryRun) => processJob(jobFor(svgSource(60, SQUARE), { dryRun })))
    expect(dry?.violations).toEqual([])
    expect(drawnLines(dry?.gcode ?? '')).toEqual([])
    const [low, high] = [drawnLines(real?.gcode ?? ''), drawnLines(dry?.gcode ?? '', 10)]
    expect(high.map(({ points }) => points.length)).toEqual(low.map(({ points }) => points.length))
    expect(extentOf(high).left).toBeCloseTo(extentOf(low).left, 2)
  })
})

describe('calibrationJob', () => {
  const options = { dryRun: false, date: '2026-12-25' }

  test('draws a dot in the middle of the sheet, then a 50 mm square around it', () => {
    const { gcode, violations, clipped } = calibrationJob(A6, DEFAULT_PROFILE, options)
    expect(violations).toEqual([])
    expect(clipped).toBe(0)
    expect(gcode).toContain('; Drawing: Calibration\n')

    const [dot, ...rest] = drawnLines(gcode)
    const square = extentOf(rest)
    expect(rest).toHaveLength(1)
    expect([square.width, square.height]).toEqual([expect.closeTo(50, 1), expect.closeTo(50, 1)])
    expect(dot?.points).toHaveLength(1)
    expect(dot?.points[0]?.[0]).toBeCloseTo(square.left + 25, 1)
    expect(dot?.points[0]?.[1]).toBeCloseTo(square.front + 25, 1)
    expect(dot?.points[0]?.[0]).toBeCloseTo(A6.originX + A6.width / 2, 1)
  })

  test('can run above the paper first', () => {
    const { gcode, violations } = calibrationJob(A6, DEFAULT_PROFILE, { ...options, dryRun: true })
    expect(violations).toEqual([])
    expect(drawnLines(gcode)).toEqual([])
    expect(drawnLines(gcode, 10)).toHaveLength(2)
  })

  test('says so when the sheet is too small for the square, or out of reach', () => {
    expect(calibrationJob({ ...A6, width: 40 }, DEFAULT_PROFILE, options)).toMatchObject({ clipped: 1, violations: [] })
    expect(calibrationJob(FAR_AWAY, DEFAULT_PROFILE, options)).toMatchObject({ clipped: 2, violations: [], toolpath: { stats: { strokes: 0 } } })
  })
})
