import { describe, expect, test } from 'vitest'
import { contactFromLines, HEIGHT_TEST, HEIGHT_TEST_HEIGHTS } from '../core/heights'
import { DEFAULT_PROFILE, defaultProfile } from '../core/profile'
import { type Paper, type Profile, MOVE_DRAW } from '../core/types'
import { createDice } from '../geometry/testkit'
import { checkSafety } from '../validate'
import { heightTestJob } from './heightTest'
import { calibrationJob } from './job'
import { A6, BED } from './testJobs'

const OPTIONS = { dryRun: false, date: '2026-12-25' }
const LEAN = Math.tan((20 * Math.PI) / 180)

interface Nozzle {
  readonly x: number
  readonly y: number
  readonly z: number
}

/** Every place the nozzle stops at after the pause, from the text alone. */
function stops(gcode: string): readonly Nozzle[] {
  const after = gcode.slice(gcode.indexOf('M400 U1')).split('\n').map((line) => line.split(';')[0] ?? '').filter((line) => /^G[01] /.test(line))
  let at: Nozzle = { x: NaN, y: NaN, z: NaN }
  return after.map((line) => {
    const words = [...line.matchAll(/([XYZ])(-?[\d.]+)/g)].map(([, axis, value]) => [(axis ?? '').toLowerCase(), Number(value)])
    at = { ...at, ...Object.fromEntries(words) }
    return at
  })
}

/** The level moves near the paper, in the order of the file: where one line each is drawn. */
const linesIn = (gcode: string, below = 15): readonly { readonly from: Nozzle; readonly to: Nozzle }[] =>
  stops(gcode).flatMap((to, i, all) => {
    const from = all[i - 1]
    return from && from.z === to.z && from.x !== to.x && to.z <= below ? [{ from, to }] : []
  })

describe('the height test', () => {
  const { gcode, toolpath, violations, clipped, dropped, hasNoRoom } = heightTestJob(A6, DEFAULT_PROFILE, OPTIONS)
  const lines = linesIn(gcode)

  test('is a sound file', () => {
    expect({ violations, clipped, dropped, hasNoRoom }).toEqual({ violations: [], clipped: 0, dropped: 0, hasNoRoom: undefined })
    expect(gcode).toContain('; Drawing: Height test\n')
  })

  test('draws 13 lines along X, 20 mm long and 8 mm apart, from 15 mm at the back down to 9 mm at the front', () => {
    expect(lines.map(({ to }) => to.z)).toEqual(HEIGHT_TEST_HEIGHTS)
    for (const { from, to } of lines) {
      expect(Math.abs(to.x - from.x)).toBeCloseTo(20, 6)
      expect(to.y).toBe(from.y)
    }
    // On the paper: the nozzle less the pen's offset and the slide from contact.
    const rows = lines.map(({ to }) => to.y - 15 - Math.max(0, 12 - to.z) * LEAN)
    rows.slice(1).forEach((row, i) => expect((rows[i] ?? NaN) - row).toBeCloseTo(8, 1))
    expect((rows[0] ?? NaN) + (rows.at(-1) ?? NaN)).toBeCloseTo(2 * (A6.originY + A6.height / 2), 1)
  })

  test('does everything in between at 20 mm, from the first way down on, and never goes under 9 mm', () => {
    const path = stops(gcode)
    expect(path[0]?.z).toBe(20)
    const sideways = path.filter((to, i) => i > 1 && (to.x !== path[i - 1]?.x || Math.abs(to.y - (path[i - 1]?.y ?? NaN)) > 2.2) && to.z > 15)
    expect(new Set(sideways.slice(0, -1).map(({ z }) => z))).toEqual(new Set([20]))
    expect(Math.min(...path.map(({ z }) => z))).toBe(9)
    expect(path.at(-1)?.z).toBe(40)
  })

  test('keeps to its heights whatever contact height the profile holds', () => {
    for (const contactZ of [9, 10.37, 15]) {
      const file = heightTestJob(A6, { ...DEFAULT_PROFILE, contactZ }, OPTIONS)
      expect(file.violations).toEqual([])
      expect(linesIn(file.gcode).map(({ to }) => to.z)).toEqual(HEIGHT_TEST_HEIGHTS)
    }
  })

  test('shows all of its lines on the screen', () => {
    expect(toolpath.stats).toMatchObject({ strokes: 13, lifts: 13, drawLength: expect.closeTo(260, 1) })
    expect([...toolpath.kinds].filter((kind) => kind === MOVE_DRAW).length).toBeGreaterThanOrEqual(13)
  })

  test('says what it is in the header, and not the heights of a drawing', () => {
    expect(gcode).toContain('; Height test: 13 lines, the one at the back at 15 mm, each of the others 0.5 mm lower\n')
    expect(gcode).toContain('; Travel height: 20 mm\n; Lowest height allowed: 9 mm\n')
    expect(gcode).not.toContain('Draw height')
  })

  test('touches nothing on a dry run, even if the pen would touch at its first line', () => {
    const dry = heightTestJob(A6, DEFAULT_PROFILE, { ...OPTIONS, dryRun: true })
    expect(dry.violations).toEqual([])
    expect(Math.min(...stops(dry.gcode).map(({ z }) => z))).toBeGreaterThanOrEqual(15 + 1.8)
    expect(linesIn(dry.gcode, 26)).toHaveLength(13)
    expect(dry.gcode).toContain('DRY RUN: every height below is 11 mm above the real file')
  })
})

describe('a sheet without room for the height test', () => {
  test.each<[string, Paper]>([
    ['too shallow', { ...A6, height: 99 }],
    ['too narrow', { ...A6, width: 19.9 }],
    ['half under the clips', { ...A6, originX: 180 - 10 - 19 }],
    ['half out of reach', { ...A6, originY: 180 - 15 - 90 }],
    ['off the bed', { ...A6, originX: 500 }],
  ])('gets no file with fewer lines: %s', (_name, paper) => {
    const { hasNoRoom, toolpath, gcode } = heightTestJob(paper, DEFAULT_PROFILE, OPTIONS)
    expect(hasNoRoom).toBe(true)
    expect(toolpath.stats.strokes).toBe(0)
    expect(linesIn(gcode)).toEqual([])
  })
})

describe('the rules for the height test', () => {
  const { gcode } = heightTestJob(A6, DEFAULT_PROFILE, OPTIONS)
  const context = { profile: DEFAULT_PROFILE, paper: A6 }
  const codesOf = (text: string, isHeightTest?: boolean): readonly string[] =>
    [...new Set(checkSafety(text, { ...context, ...(isHeightTest === undefined ? {} : { isHeightTest }) }).map(({ code }) => code))]

  test('are for its own job only: as an ordinary file it is refused', () => {
    expect(codesOf(gcode, true)).toEqual([])
    expect(codesOf(gcode)).toContain('ink-height')
    expect(codesOf(gcode, false)).toContain('ink-height')
    expect(codesOf(`; isHeightTest: true\n; Height test\n${gcode}`)).toContain('ink-height')
    const profile = { ...DEFAULT_PROFILE, isHeightTest: true, startTemplate: `; height test\n${DEFAULT_PROFILE.startTemplate}` } as Profile
    expect(checkSafety(gcode, { profile, paper: A6 }).map(({ code }) => code)).toContain('ink-height')
  })

  test('do not take an ordinary file either, which travels too low for it', () => {
    expect(codesOf(calibrationJob(A6, DEFAULT_PROFILE, OPTIONS).gcode, true)).toContain('low-travel')
  })

  const line13 = /(G1 Y\S+ )Z9 F600/
  test.each<[string, (text: string) => string, string]>([
    ['a line between two of its heights', (text) => text.replaceAll('Z13.5 ', 'Z13.4 '), 'ink-height'],
    ['a line a hair off its height', (text) => text.replaceAll('Z13.5 ', 'Z13.51 '), 'ink-height'],
    ['anything under 9 mm', (text) => text.replace(line13, '$1Z8.99 F600'), 'too-low'],
    ['travel under 20 mm', (text) => text.replaceAll('Z20 ', 'Z19.99 '), 'low-travel'],
    ['a line at 15.5 mm, where the pen might still touch the clips', (text) => text.replaceAll('Z15 ', 'Z15.5 '), 'low-travel'],
    ['heat', (text) => text.replace('M104 S0', 'M104 S200'), 'heating'],
    ['homing with the pen down', (text) => text.replace('G1 Z40', 'G28\nG1 Z40'), 'homing-after-pause'],
    ['no pause', (text) => text.replace('M400 U1', 'M400'), 'pause-missing'],
    ['the clips', (text) => text.replace(/X\d+\.?\d* (Y\S+ F6000)/, 'X9 $1'), 'tip-at-clips'],
    ['a drag on the way down', (text) => text.replace(line13, 'G1 X90 Z9 F600'), 'ink-height'],
  ])('refuse %s', (_name, change, code) => {
    const changed = change(gcode)
    expect(changed).not.toBe(gcode)
    expect(codesOf(changed, true)).toContain(code)
  })

  test('take the paper to be met anywhere below 15 mm, with the slide that goes with it', () => {
    // The nozzle's place at 9 mm, less the offset and 2.18 mm of slide if the pen touched at 15 mm already.
    const sheet = (originY: number): Paper => ({ ...A6, height: 200, originY })
    const front = Math.min(...linesIn(gcode).map(({ to }) => to.y)) - 15 - 6 * LEAN
    const codes = (originY: number): readonly string[] => checkSafety(gcode, { profile: DEFAULT_PROFILE, paper: sheet(originY), isHeightTest: true }).map(({ code }) => code)
    expect(codes(front - 0.1)).toEqual([])
    expect(codes(front + 0.1)).toContain('tip-off-paper')
  })
})

describe('any pen, any sheet', () => {
  test('gets a file that passes, with all 13 lines, or none', () => {
    const dice = createDice(21)
    const pick = (min: number, max: number): number => Math.round(dice.number(min, max) * 100) / 100
    let drawn = 0
    for (let round = 0; round < 600; round++) {
      const base = defaultProfile(round % 2 ? 'a1' : 'a1-mini')
      const profile = { ...base, contactZ: pick(9, 15), leanDeg: pick(0, 45), penOffset: { x: pick(-60, 60), y: pick(-60, 60) } }
      const paper = round % 3 ? { width: pick(20, 250), height: pick(90, 250), originX: pick(-60, 120), originY: pick(-60, 60) } : BED
      const { violations, hasNoRoom, toolpath } = heightTestJob(paper, profile, { ...OPTIONS, dryRun: round % 5 === 0 })
      expect(violations, JSON.stringify({ profile, paper })).toEqual([])
      if (hasNoRoom) continue
      drawn += 1
      if (round % 5 !== 0) expect(toolpath.stats.strokes).toBe(HEIGHT_TEST.lines)
    }
    expect(drawn).toBeGreaterThan(200)
  })

  test('the lines that show give a contact height that is never above the real one, and at most 0.5 mm below', () => {
    const { gcode } = heightTestJob(A6, DEFAULT_PROFILE, OPTIONS)
    const heights = linesIn(gcode).map(({ to }) => to.z)
    for (let real = 9; real < 15; real += 0.01) {
      const found = contactFromLines(heights.filter((z) => z <= real).length)
      expect(real - (found ?? NaN)).toBeGreaterThanOrEqual(0)
      expect(real - (found ?? NaN)).toBeLessThan(0.5)
    }
  })
})
