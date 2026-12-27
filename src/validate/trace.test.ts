import { describe, expect, test } from 'vitest'
import { DEFAULT_PROFILE } from '../core/profile'
import { MOVE_DRAW, MOVE_TRAVEL, MOVE_VERTICAL } from '../core/types'
import type { Profile, Toolpath } from '../core/types'
import { DRY_RUN_FILE, OTHER_PENS, SPEC_FILE, specFileFor, withInserted, withLines } from './fixtures'
import { traceToolpath } from './trace'

const trace = (text: string, changes: Partial<Profile> = {}): Toolpath =>
  traceToolpath(text, { ...DEFAULT_PROFILE, ...changes })

const kindsOf = (toolpath: Toolpath): readonly number[] => [...toolpath.kinds]

/** x0, y0, x1, y1 of the move made by a line of the file. */
const moveAt = (toolpath: Toolpath, line: number): readonly number[] => {
  const index = toolpath.lines.indexOf(line)
  if (index < 0) return []
  return [...toolpath.coords.slice(index * 4, index * 4 + 4)].map((value) => Math.round(value * 100) / 100)
}

const kindAt = (toolpath: Toolpath, line: number): number | undefined => toolpath.kinds[toolpath.lines.indexOf(line)]

const isFinite = (values: Iterable<number>): boolean => [...values].every(Number.isFinite)

describe('the example from the spec', () => {
  const toolpath = trace(SPEC_FILE)

  test('has one move for each line after the pause that moves something', () => {
    expect(toolpath.count).toBe(9)
    expect([...toolpath.lines]).toEqual([10, 11, 12, 13, 14, 15, 16, 17, 18])
    expect(kindsOf(toolpath)).toEqual([
      MOVE_VERTICAL,
      MOVE_TRAVEL,
      MOVE_DRAW,
      MOVE_VERTICAL,
      MOVE_DRAW,
      MOVE_VERTICAL,
      MOVE_VERTICAL,
      MOVE_VERTICAL,
      MOVE_TRAVEL,
    ])
  })

  test('draws from (60, 80) to (90, 80), where the tip is and not the nozzle', () => {
    expect(moveAt(toolpath, 14)).toEqual([60, 80, 90, 80])
  })

  test('shows the touch as a dot at the start of the line', () => {
    expect(moveAt(toolpath, 12)).toEqual([60, 80, 60, 80])
  })

  test('keeps the tip in place during the press and the release', () => {
    expect(moveAt(toolpath, 13)).toEqual([60, 80, 60, 80])
    expect(moveAt(toolpath, 15)).toEqual([90, 80, 90, 80])
  })

  test('counts no way to the first point, as nobody knows where the nozzle was', () => {
    expect(moveAt(toolpath, 10)).toEqual([60, 80, 60, 80])
    expect(moveAt(toolpath, 11)).toEqual([60, 80, 60, 80])
  })

  test('ends with the bed brought forward', () => {
    expect(moveAt(toolpath, 18)).toEqual([90, 80, 90, 155])
  })

  test('takes distance over speed, in three dimensions', () => {
    const press = Math.hypot(0.73, 2) / 10
    const steps = [14 / 10, 0, 4 / 10, press, 30 / 30, press, 4 / 10, 24 / 10, 75 / 100]
    let clock = 0
    steps.forEach((seconds, index) => {
      clock += seconds
      expect(toolpath.endTimes[index]).toBeCloseTo(clock, 4)
    })
    expect(toolpath.stats.seconds).toBeCloseTo(clock, 6)
  })

  test('has one stroke, one lift, 30 mm of ink and 75 mm of travel', () => {
    expect(toolpath.stats).toMatchObject({ strokes: 1, lifts: 1 })
    expect(toolpath.stats.drawLength).toBeCloseTo(30, 6)
    expect(toolpath.stats.travelLength).toBeCloseTo(75, 6)
  })

  test('comes in arrays of exactly the right size, so their memory can be handed over whole', () => {
    expect(toolpath.coords.buffer.byteLength).toBe(9 * 4 * 4)
    expect(toolpath.kinds.buffer.byteLength).toBe(9)
    expect(toolpath.lines.buffer.byteLength).toBe(9 * 4)
    expect(toolpath.endTimes.buffer.byteLength).toBe(9 * 4)
  })
})

describe('strokes', () => {
  test('a dot is a touch with no line', () => {
    const toolpath = trace(withLines({ 14: '', 15: 'G1 Y95 Z12 F600' }))
    expect(kindsOf(toolpath).filter((kind) => kind === MOVE_DRAW)).toHaveLength(1)
    expect(toolpath.stats).toMatchObject({ strokes: 1, lifts: 1, drawLength: 0 })
  })

  test('every point of a line is a move of its own', () => {
    const corner = 'G1 X90 Y95.73 F1800\nG1 X90 Y115.73\nG1 X60'
    const toolpath = trace(withLines({ 14: corner, 15: 'G1 Y115 Z12 F600' }))
    expect(moveAt(toolpath, 15)).toEqual([90, 80, 90, 100])
    expect(moveAt(toolpath, 16)).toEqual([90, 100, 60, 100])
    expect(toolpath.stats.drawLength).toBeCloseTo(80, 6)
  })

  test('a second stroke adds the way between the two', () => {
    const toolpath = trace(withInserted(16, 'G1 X90 Y55 F6000', 'G1 Z12 F600', 'G1 Z16 F600'))
    expect(moveAt(toolpath, 17)).toEqual([90, 80, 90, 40])
    expect(kindAt(toolpath, 17)).toBe(MOVE_TRAVEL)
    expect(toolpath.stats).toMatchObject({ strokes: 2, lifts: 2 })
    expect(toolpath.stats.travelLength).toBeCloseTo(40 + 115, 6)
  })

  test('the pen offset moves the picture', () => {
    const toolpath = trace(SPEC_FILE, { penOffset: { x: -4, y: 25 } })
    expect(moveAt(toolpath, 14)).toEqual([56, 70, 86, 70])
  })

  test.each(OTHER_PENS)('a file made for another pen draws the same line: %j', (changes) => {
    const toolpath = trace(specFileFor({ ...DEFAULT_PROFILE, ...changes }), changes)
    expect(moveAt(toolpath, 14)).toEqual([60, 80, 90, 80])
    expect(toolpath.stats).toMatchObject({ strokes: 1, lifts: 1 })
  })

  test('a dry run never draws', () => {
    const toolpath = trace(DRY_RUN_FILE)
    expect(kindsOf(toolpath)).not.toContain(MOVE_DRAW)
    expect(toolpath.stats).toMatchObject({ strokes: 0, lifts: 0, drawLength: 0 })
    expect(kindAt(toolpath, 14)).toBe(MOVE_TRAVEL)
  })
})

describe('what counts as a move', () => {
  test('nothing before the pause, although it sets where the pen is', () => {
    const toolpath = trace(withInserted(7, 'G1 X30 Y55 F6000'))
    expect(toolpath.lines[0]).toBe(11)
    expect(moveAt(toolpath, 12)).toEqual([30, 40, 60, 80])
    expect(toolpath.stats.travelLength).toBeCloseTo(50 + 75, 6)
  })

  test('only the first pause starts the clock', () => {
    const toolpath = trace(withInserted(16, 'M400 U1'))
    expect(toolpath.count).toBe(9)
  })

  test('everything, in a file that never pauses', () => {
    const toolpath = trace(withLines({ 9: 'M400' }))
    expect(toolpath.lines[0]).toBe(7)
    expect(toolpath.count).toBe(10)
  })

  test('going to zero, which is a place like any other', () => {
    const toolpath = trace('M400 U1\nG1 X50 Y65 Z16 F600\nG1 X0 Y0\nG1 X50 Y65\nG1 Z0\nG1 Z6')
    expect(moveAt(toolpath, 3)).toEqual([50, 50, 0, -15])
    expect(moveAt(toolpath, 4)).toEqual([0, -15, 50, 50])
    expect(toolpath.stats.seconds).toBeCloseTo((2 * Math.hypot(50, 65) + 16 + 6) / 10, 6)
  })

  test('not a line that sets the speed or repeats the position', () => {
    const toolpath = trace(withInserted(14, 'G1 F600', 'G1 X90 Y95.73', 'G1'))
    expect(toolpath.count).toBe(9)
  })

  test.each([
    [0.01, MOVE_VERTICAL, 30],
    [0.02, MOVE_DRAW, 30.02],
  ])('a sideways shift of %d mm on the paper is of kind %i', (shift, kind, drawLength) => {
    const toolpath = trace(withInserted(14, `G1 X${90 + shift}`))
    expect(kindAt(toolpath, 15)).toBe(kind)
    expect(toolpath.stats.drawLength).toBeCloseTo(drawLength, 6)
  })
})

describe('files that break the rules are still shown', () => {
  test('a slanted plunge draws from where it lands', () => {
    const toolpath = trace(withLines({ 12: '', 13: 'G1 X90 Y95 Z10 F600', 14: '' }))
    const [x0, y0, x1, y1] = moveAt(toolpath, 13)
    expect(kindAt(toolpath, 13)).toBe(MOVE_DRAW)
    expect(x0).toBeCloseTo(80, 0)
    expect([y0, x1, y1]).toEqual([80, 90, 79.27])
    expect(toolpath.stats).toMatchObject({ strokes: 1, lifts: 1 })
  })

  test('a slanted lift from pressing draws up to where it leaves', () => {
    const toolpath = trace(withLines({ 15: '', 16: 'G1 X120 Z16 F600' }))
    expect(kindAt(toolpath, 16)).toBe(MOVE_DRAW)
    expect(moveAt(toolpath, 16)[2]).toBeCloseTo(100, 0)
  })

  test('a slanted lift from the contact height travels', () => {
    const toolpath = trace(withLines({ 16: 'G1 X120 Z16 F600' }))
    expect(kindAt(toolpath, 16)).toBe(MOVE_TRAVEL)
    expect(moveAt(toolpath, 16)).toEqual([90, 80, 120, 80])
  })

  test('dragging the pen through the air at a low height is travel', () => {
    const toolpath = trace(withLines({ 12: '', 13: '', 14: 'G1 X90 Z14 F600', 15: '' }))
    expect(kindAt(toolpath, 14)).toBe(MOVE_TRAVEL)
    expect(toolpath.stats.strokes).toBe(0)
  })

  test('a line with filament still moves the pen', () => {
    const toolpath = trace(withLines({ 14: 'G1 X90 Y95.73 E5 F1800' }))
    expect(moveAt(toolpath, 14)).toEqual([60, 80, 90, 80])
  })

  test('a movement with no usable speed takes no time', () => {
    const toolpath = trace('G1 X10 Y25\nG1 X20\nG1 X30 F600\nG1 X40\nG1 X50 F0\nG1 X60 F-60')
    expect([...toolpath.endTimes]).toEqual([0, 0, 1, 2, 2, 2])
  })

  test('landing from an unknown height is a touch', () => {
    const toolpath = trace('G1 X10 Y25 F600\nG1 Z10')
    expect(moveAt(toolpath, 1)).toEqual([10, 10, 10, 10])
    expect(kindsOf(toolpath)).toEqual([MOVE_TRAVEL, MOVE_DRAW])
    expect(toolpath.stats.strokes).toBe(1)
  })

  test.each([
    ['G1 Y170 F6000', 'G1 X50'],
    ['G1 X50 F6000', 'G1 Y170'],
  ])('the first way along each axis counts as nothing, although it is travel: %s, then %s', (first, second) => {
    const toolpath = trace(`M400 U1\n${first}\n${second}\nG1 X90`)
    expect(kindsOf(toolpath)).toEqual([MOVE_TRAVEL, MOVE_TRAVEL, MOVE_TRAVEL])
    expect(moveAt(toolpath, 2)).toEqual([50, 155, 50, 155])
    expect(moveAt(toolpath, 3)).toEqual([50, 155, 50, 155])
    expect(toolpath.stats.travelLength).toBeCloseTo(40, 6)
  })

  test.each([
    ['an empty file', '', 0],
    ['no movement at all', 'G28\nM400 U1\nM104 S0', 0],
    ['text that is no G-code', 'hello\n{"a": 1}\nG1 X\nG91', 0],
    ['heights only', 'M400 U1\nG1 Z16 F600\nG1 Z40', 2],
    ['one axis only', 'M400 U1\nG1 Y170 F6000\nG1 Y20', 2],
  ])('%s gives finite numbers', (_name, text, count) => {
    const toolpath = trace(text)
    expect(toolpath.count).toBe(count)
    expect(isFinite(toolpath.coords)).toBe(true)
    expect(isFinite(toolpath.endTimes)).toBe(true)
    expect(isFinite(Object.values(toolpath.stats))).toBe(true)
  })
})
