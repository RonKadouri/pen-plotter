import { describe, expect, test } from 'vitest'
import { DEFAULT_PROFILE } from '../core/profile'
import type { Paper, Point, Profile, Stroke } from '../core/types'
import * as gcode from './index'

/**
 * These tests read nothing but the finished text and move a simulated pen with it. The
 * formula below is the spec's, written out again so it does not lean on the code it checks.
 */

const { applyMeasurement, buildGcode, calibrationStrokes } = gcode

/** The pen as it is really mounted, which is not always what the profile says. */
interface MountedPen {
  readonly offsetX: number
  readonly offsetY: number
  readonly contactZ: number
  readonly leanDeg: number
}

interface Nozzle extends Point {
  readonly z: number
}

const SHEET: Paper = { width: 148, height: 180, originX: 16, originY: 0 }
const INFO = { name: 'test', date: '2026-12-24', seconds: 1, dryRun: false }

/** The file writes positions to 0.01 mm, so each one may be off by half of that. */
const ROUNDING = 0.0051

const write = (strokes: readonly Stroke[], profile: Profile): string =>
  buildGcode({ paper: SHEET, strokes, profile }, INFO)

/** Where the nozzle stands after each move that follows the pause. */
function nozzlePath(text: string): readonly Nozzle[] {
  const lines = text.split('\n').map((line) => line.split(';')[0])
  const afterPause = lines.slice(lines.findIndex((line) => line.startsWith('M400 U1')) + 1)
  const path: Nozzle[] = []
  let nozzle: Nozzle = { x: Number.NaN, y: Number.NaN, z: Number.NaN }
  for (const line of afterPause.filter((command) => command.startsWith('G1'))) {
    const words = [...line.matchAll(/([XYZ])(\S+)/g)].map(([, axis, value]) => [axis.toLowerCase(), Number(value)])
    nozzle = { ...nozzle, ...Object.fromEntries(words) }
    path.push(nozzle)
  }
  return path
}

/** nozzleX = paperX + bedOriginX - penOffsetX and nozzleY = paperY + bedOriginY + penOffsetY(Z), solved for the paper. */
function tipOnPaper(nozzle: Nozzle, pen: MountedPen): Point {
  const penOffsetY = pen.offsetY + Math.max(0, pen.contactZ - nozzle.z) * Math.tan((pen.leanDeg * Math.PI) / 180)
  return { x: nozzle.x - SHEET.originX + pen.offsetX, y: nozzle.y - SHEET.originY - penOffsetY }
}

function expectNear(actual: Point, expected: Point, tolerance: number): void {
  expect(Math.abs(actual.x - expected.x)).toBeLessThanOrEqual(tolerance)
  expect(Math.abs(actual.y - expected.y)).toBeLessThanOrEqual(tolerance)
}

test('the folder offers what the contract lists and nothing else', () => {
  expect(Object.keys(gcode).sort()).toEqual([
    'CALIBRATION_SQUARE',
    'applyMeasurement',
    'buildGcode',
    'calibrationStrokes',
    'toFileName',
  ])
})

describe('a pen that matches the profile', () => {
  const strokes: readonly Stroke[] = [
    { points: [{ x: 12.345, y: 70.111 }, { x: 60.5, y: 20 }, { x: 60.5, y: 99.999 }], closed: false, pen: 0 },
    { points: [{ x: 40, y: 40 }], closed: false, pen: 0 },
    { points: [{ x: 1 / 3, y: 2 / 3 }, { x: 80 / 7, y: 50 / 9 }, { x: 5, y: 130 }], closed: true, pen: 0 },
  ]

  /**
   * Where the tip should be after every move. It stops over the start while the pen travels,
   * touches and is pressed, and over the end while it is released and lifts.
   */
  const expectedTips: readonly Point[] =
    strokes.flatMap(({ points, closed }) => {
      const drawn = closed ? [...points, points[0]] : points
      const start = Array.from({ length: 2 }, () => drawn[0])
      const end = Array.from({ length: 2 }, () => drawn[drawn.length - 1])
      return [...start, ...drawn, ...end]
    })

  test.each<[string, Partial<Profile>]>([
    ['the default profile', {}],
    ['a pen beside and behind the nozzle', { penOffset: { x: -3.25, y: -8.5 } }],
    ['a steep pen that touches early', { leanDeg: 45, contactZ: 13.7 }],
    ['an upright pen', { leanDeg: 0 }],
    ['a pen that touches late', { contactZ: 9.05 }],
  ])('traces every stroke and rests while it is pressed and released: %s', (_name, changes) => {
    const profile = { ...DEFAULT_PROFILE, ...changes }
    const { penOffset, contactZ, leanDeg } = profile
    const pen: MountedPen = { offsetX: penOffset.x, offsetY: penOffset.y, contactZ, leanDeg }
    // The first move is the opening's descent to travel height, the last two are the ending.
    const tips = nozzlePath(write(strokes, profile)).slice(1, -2).map((nozzle) => tipOnPaper(nozzle, pen))
    expect(tips).toHaveLength(expectedTips.length)
    tips.forEach((tip, i) => expectNear(tip, expectedTips[i], ROUNDING))
  })
})

describe('calibrating a pen that does not match the profile', () => {
  const TARGET: Point = { x: 74, y: 82 }

  /** Rounded like the file: 2 mm under contact. */
  const drawZOf = ({ contactZ }: Profile): number => Math.round((contactZ - 2) * 100) / 100

  /** Draws the calibration file and "measures" where its first mark, the dot, ended up. */
  function dotOnPaper(profile: Profile, pen: MountedPen): Point {
    const pressed = nozzlePath(write(calibrationStrokes(TARGET), profile)).find(({ z }) => z === drawZOf(profile))
    if (!pressed) throw new Error('The dot was never drawn')
    return tipOnPaper(pressed, pen)
  }

  const PENS: readonly [string, MountedPen][] = [
    ['sits further right', { offsetX: 2.4, offsetY: 15, contactZ: 12, leanDeg: 20 }],
    ['sits further left and closer to the nozzle', { offsetX: -1.85, offsetY: 12.6, contactZ: 12, leanDeg: 20 }],
    ['sits further forward', { offsetX: 0, offsetY: 17.95, contactZ: 12, leanDeg: 20 }],
    ['touches earlier', { offsetX: 1.1, offsetY: 16.3, contactZ: 13.4, leanDeg: 20 }],
    ['touches later', { offsetX: -0.7, offsetY: 13.9, contactZ: 10.6, leanDeg: 20 }],
    ['would only touch below the old draw height', { offsetX: 0.3, offsetY: 14.2, contactZ: 9.2, leanDeg: 20 }],
  ]

  test.each(PENS)('%s: the corrected file lands on target', (_name, pen) => {
    const dot = dotOnPaper(DEFAULT_PROFILE, pen)
    const current = { ...DEFAULT_PROFILE, contactZ: pen.contactZ }
    const corrected = applyMeasurement(DEFAULT_PROFILE, TARGET, { dotX: dot.x, dotY: dot.y }, current)
    expectNear(dotOnPaper(corrected, pen), TARGET, 2 * ROUNDING)
    // It finds the pen's real numbers, not just any that happen to cancel out.
    expectNear(corrected.penOffset, { x: pen.offsetX, y: pen.offsetY }, 2 * ROUNDING)
    expect(corrected.contactZ).toBe(pen.contactZ)
  })

  test.each(PENS)('%s: the corrected file also lands on target when the height was not measured', (_name, pen) => {
    const dot = dotOnPaper(DEFAULT_PROFILE, pen)
    const corrected = applyMeasurement(DEFAULT_PROFILE, TARGET, { dotX: dot.x, dotY: dot.y })
    expectNear(dotOnPaper(corrected, pen), TARGET, 2 * ROUNDING)
  })

  test('measuring a second time changes nothing', () => {
    const [, pen] = PENS[3]
    const first = dotOnPaper(DEFAULT_PROFILE, pen)
    const once = applyMeasurement(DEFAULT_PROFILE, TARGET, { dotX: first.x, dotY: first.y }, { ...DEFAULT_PROFILE, contactZ: pen.contactZ })
    const second = { dotX: TARGET.x, dotY: TARGET.y }
    expect(applyMeasurement(once, TARGET, second)).toEqual(once)
  })

  test('the square is 50 mm on paper even before the offsets are right', () => {
    const [, pen] = PENS[1]
    const pressed = nozzlePath(write(calibrationStrokes(TARGET), DEFAULT_PROFILE)).filter(
      ({ z }) => z === drawZOf(DEFAULT_PROFILE),
    )
    // The dot is pressed once, then the square starts at a corner and comes back to it.
    const [, ...corners] = pressed.map((nozzle) => tipOnPaper(nozzle, pen))
    const sides = corners.slice(1).map(({ x, y }, i) => Math.hypot(x - corners[i].x, y - corners[i].y))
    expect(sides.map((side) => side.toFixed(2))).toEqual(['50.00', '50.00', '50.00', '50.00'])
  })
})
