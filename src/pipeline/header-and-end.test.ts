// @vitest-environment jsdom
import { describe, expect, test } from 'vitest'
import { DEFAULT_PROFILE, defaultProfile } from '../core/profile'
import type { Profile } from '../core/types'
import { formatDuration } from '../ui/tool/format'
import { laidOut, sheetSize } from '../ui/tool/sheets'
import { calibrationJob, processJob } from './job'
import { jobFor, svgSource } from './testJobs'

const OPTIONS = { dryRun: false, date: 'x' }

describe('a bed that ends sooner', () => {
  test.each([
    ['a1-mini', 169.99],
    ['a1-mini', 150],
    ['a1', 240],
  ] as const)('on the %s, %f mm deep, still gets a file', (printer, y) => {
    const base = defaultProfile(printer)
    const profile = { ...base, bed: { ...base.bed, y } }
    const { violations, gcode } = calibrationJob(laidOut(sheetSize('a6', printer), profile), profile, OPTIONS)
    expect(violations).toEqual([])
    expect(gcode).toContain(`\nG1 Y${y - 10} F6000 `)
  })
})

describe('the time in the header', () => {
  const dots = Array.from({ length: 200 }, (_, i) => `<path d="M${10 + (i % 20) * 5} ${10 + Math.floor(i / 20) * 5}h0"/>`).join('')
  const source = svgSource(120, `<g fill="none" stroke="black" stroke-linecap="round">${dots}</g>`)
  const steep: Profile = { ...DEFAULT_PROFILE, leanDeg: 45, contactZ: 15 }
  const inHeader = (gcode: string): string | undefined => /^; Estimated time: (\S+)/m.exec(gcode)?.[1]
  /** The header always shows hours. */
  const onScreen = (seconds: number): string => (seconds < 3600 ? `0:${formatDuration(seconds).padStart(5, '0')}` : formatDuration(seconds))

  test.each([
    ['a pen pressed 2 mm', DEFAULT_PROFILE],
    ['a pen that leans and touches early', steep],
  ])('is the time on the screen, for %s, and the same for its dry run', (_name, profile) => {
    const [real, dry] = [false, true].map((dryRun) => processJob(jobFor(source, { profile, dryRun })))
    const seconds = real?.toolpath.stats.seconds ?? 0
    expect(seconds).toBeGreaterThan(200)
    expect(inHeader(real?.gcode ?? '')).toBe(onScreen(seconds))
    expect(inHeader(dry?.gcode ?? '')).toBe(onScreen(seconds))
    expect(dry?.toolpath.stats.seconds).toBeCloseTo(seconds, 6)
  })

  test('counts the way out even when nothing is drawn, as the screen does', () => {
    const { gcode, toolpath } = processJob(jobFor(svgSource(60, '<text>no ink</text>')))
    expect(inHeader(gcode)).toBe(onScreen(toolpath.stats.seconds))
  })
})
