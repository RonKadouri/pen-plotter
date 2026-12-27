// @vitest-environment jsdom
import { describe, expect, test } from 'vitest'
import { drawnLines, extentOf } from '../../e2e/penPath'
import { DEFAULT_PROFILE, defaultProfile, PROFILE_LIMITS } from '../core/profile'
import { checkProfile } from '../core/profileFile'
import type { Paper, Profile } from '../core/types'
import { createDice, timed } from '../geometry/testkit'
import { importSvg } from '../import/svg'
import { checkSafety } from '../validate'
import { processJob, type JobInput } from './job'
import { BED, jobFor, pictureSource, svgSource } from './testJobs'

/* The specification's acceptance list, as far as it can be checked without a printer. */

/** Computing is what counts for the speed, not the clock, and next to other tests the clock runs on. */
const PATIENT = { timeout: 60_000 }

describe('an SVG', PATIENT, () => {
  /** With a short line near its top left corner, so a drawing that is turned or mirrored shows. */
  const { gcode } = processJob(jobFor(svgSource(100, '<rect width="100" height="100" fill="none" stroke="black"/><path d="M10 10H30" stroke="black"/>')))
  const lines = drawnLines(gcode)

  test('square of 100 mm is 100 mm on the paper', () => {
    const { width, height } = extentOf(lines)
    expect(width).toBeCloseTo(100, 1)
    expect(height).toBeCloseTo(100, 1)
  })

  test('is neither upside down nor in a mirror', () => {
    const { left, front } = extentOf(lines)
    const mark = extentOf(lines.filter(({ points }) => points.length === 2))
    expect(mark.left - left).toBeCloseTo(10, 1)
    expect(mark.width).toBeCloseTo(20, 1)
    // The top of the page is the side away from you.
    expect(mark.front - front).toBeCloseTo(90, 1)
  })

  test('with 5,000 lines is ready in less than 5 seconds, with less way through the air than in its own order', () => {
    const { number: at } = createDice(5)
    const paths = Array.from({ length: 5000 }, () => {
      const [x, y] = [at(5, 145), at(5, 145)]
      const corners = Array.from({ length: 8 }, () => `L${x + at(-4, 4)} ${y + at(-4, 4)}`)
      return { x, y, d: `M${x} ${y}${corners.join('')}` }
    })
    const text = `<svg xmlns="http://www.w3.org/2000/svg" width="150mm" height="150mm" viewBox="0 0 150 150" fill="none" stroke="black">${paths.map(({ d }) => `<path d="${d}"/>`).join('')}</svg>`
    const between = paths.slice(1).reduce((sum, { x, y }, i) => sum + Math.hypot(x - (paths[i]?.x ?? 0), y - (paths[i]?.y ?? 0)), 0)

    const { result, ms } = timed(() => processJob(jobFor({ kind: 'vector', drawing: importSvg(text, 'many') })))
    const { toolpath, violations } = result
    expect(ms).toBeLessThan(5000)
    expect(violations).toEqual([])
    expect(toolpath.stats.strokes).toBeGreaterThan(4500)
    expect(toolpath.stats.travelLength).toBeLessThan(between / 10)
  })
})

describe('a scanned sketch', PATIENT, () => {
  /** Rings and rays, 5 pixels wide, on a sheet of 2000 by 2000. */
  const scan = pictureSource(2000, 2000, (x, y) => {
    const [dx, dy] = [x - 1000, y - 1000]
    const distance = Math.hypot(dx, dy)
    if (distance > 950) return false
    const ray = (Math.atan2(dy, dx) / (2 * Math.PI)) * 24
    return Math.abs((distance % 100) - 50) < 2.5 || (distance > 60 && Math.abs(ray - Math.round(ray)) * ((2 * Math.PI) / 24) * distance < 2.5)
  })

  test('becomes one line down the middle, not two edges', () => {
    const line = pictureSource(400, 200, (x, y) => x >= 50 && x < 350 && Math.abs(y - 100) < 6)
    const { strokes, drawLength } = processJob(jobFor(line)).toolpath.stats
    expect(strokes).toBe(1)
    expect(drawLength).toBeGreaterThan((280 * 25.4) / 96)
    expect(drawLength).toBeLessThan((302 * 25.4) / 96)
  })

  test('follows a new threshold in less than a second', () => {
    const placement = { scale: 0.28, rotationDeg: 0, centerX: 90, centerY: 82 }
    // The best of three, because the first one also has to warm up.
    const times = [120, 140, 160].map((threshold) => {
      const { result, ms } = timed(() => processJob(jobFor(scan, { placement, trace: { mode: 'centerline', threshold, invert: false, minSize: 4 } })))
      expect(result.violations).toEqual([])
      return ms
    })
    expect(Math.min(...times)).toBeLessThan(1000)
  })
})

describe('whatever goes in, the file passes its own checks', PATIENT, () => {
  type Range = { readonly min: number; readonly max: number }

  function randomProfile(at: (min: number, max: number) => number): Profile {
    const pick = ({ min, max }: Range): number => Math.round(at(min, max) * 100) / 100
    for (;;) {
      const profile: Profile = {
        ...DEFAULT_PROFILE,
        penOffset: { x: pick(PROFILE_LIMITS.penOffset), y: pick(PROFILE_LIMITS.penOffset) },
        contactZ: pick(PROFILE_LIMITS.contactZ),
        leanDeg: pick(PROFILE_LIMITS.leanDeg),
        drawSpeed: pick(PROFILE_LIMITS.drawSpeed),
        travelSpeed: pick(PROFILE_LIMITS.travelSpeed),
      }
      if (checkProfile(profile).length === 0) return profile
    }
  }

  function randomJob(seed: number): JobInput {
    const { number: at } = createDice(seed)
    const n = (min: number, max: number): string => at(min, max).toFixed(3)
    const shapes = [
      `<rect x="${n(0, 60)}" y="${n(0, 60)}" width="${n(0, 40)}" height="${n(0, 40)}" rx="${n(0, 9)}"/>`,
      `<circle cx="${n(0, 100)}" cy="${n(0, 100)}" r="${n(0.01, 40)}" fill="none" stroke="black"/>`,
      `<path d="M${n(0, 100)} ${n(0, 100)}C${n(-50, 150)} ${n(-50, 150)} ${n(-50, 150)} ${n(-50, 150)} ${n(0, 100)} ${n(0, 100)}Z"/>`,
      `<path d="M${n(0, 100)} ${n(0, 100)}h0" stroke="black" stroke-linecap="round"/>`,
      `<polyline points="${Array.from({ length: 12 }, () => `${n(0, 100)},${n(0, 100)}`).join(' ')}" fill="none" stroke="black"/>`,
    ].filter(() => at(0, 1) < 0.7)
    const paper: Paper = at(0, 1) < 0.3 ? BED : { width: at(20, 220), height: at(20, 220), originX: at(-40, 120), originY: at(-40, 120) }
    return jobFor(svgSource(100, shapes.join('')), {
      paper,
      profile: at(0, 1) < 0.3 ? DEFAULT_PROFILE : randomProfile(at),
      placement: { scale: at(0.05, 3), rotationDeg: at(-180, 180), centerX: at(-20, 200), centerY: at(-20, 200) },
      hatch: at(0, 1) < 0.5 ? { angleDeg: at(-180, 180), spacing: at(0.4, 5) } : null,
      dryRun: at(0, 1) < 0.3,
    })
  }

  test('for 400 random drawings, sheets, places and pens', () => {
    const refused = Array.from({ length: 400 }, (_, i) => i + 1).flatMap((seed) => {
      const input = randomJob(seed)
      const [first] = processJob(input).violations
      return first ? [{ seed, ...first, profile: input.profile, dryRun: input.dryRun }] : []
    })
    expect(refused).toEqual([])
  })
})

describe('a drawing across the whole bed of the A1, from clip to clip', PATIENT, () => {
  const profile = defaultProfile('a1')
  const paper: Paper = { width: 256, height: 240, originX: 0, originY: 0 }
  const source = svgSource(240, '<path d="M2 0H238V240H2Z" fill="none" stroke="black"/>')
  const job = jobFor(source, { profile, paper, placement: { scale: 1, rotationDeg: 0, centerX: 128, centerY: 120 } })

  test.each([false, true])('passes every check at its full size, dry run: %s', (dryRun) => {
    const { gcode, violations, clipped } = processJob({ ...job, dryRun })
    expect(violations).toEqual([])
    expect(clipped).toBe(0)
    expect(gcode).toContain('Pen drawing for the Bambu Lab A1\n')
    expect(gcode).toContain('G1 Y246 F6000')
  })

  test('is refused for the A1 mini, whatever bed its profile claims', () => {
    const { gcode } = processJob(job)
    const mini = { ...DEFAULT_PROFILE, bed: profile.bed }
    expect(checkSafety(gcode, { profile: mini, paper }).map(({ code }) => code)).toContain('nozzle-out-of-bed')
  })
})
