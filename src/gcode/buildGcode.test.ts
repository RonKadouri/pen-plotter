import { describe, expect, test } from 'vitest'
import { DEFAULT_PROFILE } from '../core/profile'
import type { Paper, Point, Profile, Stroke } from '../core/types'
import { buildGcode } from './buildGcode'
import type { FileInfo } from './header'

const SHEET: Paper = { width: 180, height: 180, originX: 0, originY: 0 }
const INFO: FileInfo = { name: 'cat.svg', date: '2026-12-24', seconds: 3725.4, dryRun: false }

const at = (x: number, y: number): Point => ({ x, y })
const open = (...points: readonly Point[]): Stroke => ({ points, closed: false, pen: 0 })
const loop = (...points: readonly Point[]): Stroke => ({ points, closed: true, pen: 0 })

interface Changes {
  readonly strokes?: readonly Stroke[]
  readonly paper?: Partial<Paper>
  readonly profile?: Partial<Profile>
  readonly info?: Partial<FileInfo>
}

const write = ({ strokes = [], paper, profile, info }: Changes = {}): string =>
  buildGcode(
    { strokes, paper: { ...SHEET, ...paper }, profile: { ...DEFAULT_PROFILE, ...profile } },
    { ...INFO, ...info },
  )

const isComment = (line: string): boolean => line.startsWith(';')

const withoutHeader = (text: string): string => {
  const lines = text.split('\n')
  return lines.slice(lines.findIndex((line) => !isComment(line))).join('\n')
}

/** The lines written for the strokes alone, between the two templates. */
const drawnLines = (changes: Changes): readonly string[] => {
  const markers = { startTemplate: 'START', endTemplate: 'END' }
  const lines = write({ ...changes, profile: { ...changes.profile, ...markers } }).split('\n')
  return lines.slice(lines.indexOf('START') + 1, lines.indexOf('END'))
}

/** What a machine would act on: no comments, no empty lines. */
const commands = (text: string): readonly string[] =>
  text
    .split(/\r\n|\n|\r/)
    .map((line) => line.split(';')[0].trim())
    .filter((line) => line !== '')

// Copied from the spec. The comments in the drawing part are the spec's explanation, not output.
const SPEC_START = `G21              ; mm
G90              ; absolute moves
M104 S0          ; nozzle heater off
M140 S0          ; bed heater off
M106 P1 S0       ; part fan off
G28              ; home, pen parked
G1 Z30 F600      ; lift clear
M106 P1 S0       ; fan off again after homing
M400 U1          ; pause: lower the pen, press Resume
G1 Z16 F600      ; travel height
`
const SPEC_LINE = `G1 X60 Y95 F6000
G1 Z12 F600
G1 Y95.73 Z10 F600
G1 X90 Y95.73 F1800
G1 Y95 Z12 F600
G1 Z16 F600
`
const SPEC_END = `G1 Z40 F600      ; lift
G1 Y170 F6000    ; bring the bed forward
M400             ; wait for moves to finish
M104 S0
M140 S0
M106 P1 S0
`

describe('the whole file', () => {
  test('is the spec example to the character once the header is taken off', () => {
    const text = write({ strokes: [open(at(60, 80), at(90, 80))] })
    expect(withoutHeader(text)).toBe(SPEC_START + SPEC_LINE + SPEC_END)
  })

  test('is only the opening and the ending when there is nothing to draw', () => {
    expect(withoutHeader(write())).toBe(SPEC_START + SPEC_END)
  })

  test('opens with comments that record how it was made', () => {
    const lines = write({ paper: { width: 148, height: 180, originX: 16 } }).split('\n')
    expect(lines.slice(0, lines.indexOf('G21              ; mm'))).toEqual([
      '; Pen drawing for the Bambu Lab A1 mini',
      '; Drawing: cat.svg',
      '; Date: 2026-12-24',
      '; Estimated time: 1:02:05 (h:mm:ss, without homing and the pause)',
      '; Bed: 180 x 180 mm',
      '; Pen offset: 0 mm to the right, 15 mm in front of the nozzle',
      '; Contact height: 12 mm',
      '; Draw height: 10 mm',
      '; Travel height: 16 mm',
      '; Lowest height allowed: 8 mm',
      '; Pen lean: 20 degrees',
      '; Line width: 0.4 mm',
      '; Draw speed: 30 mm/s',
      '; Travel speed: 100 mm/s',
      '; Paper: 148 x 180 mm',
      '; Paper corner on the bed: X16 Y0',
    ])
  })

  test('leaves the job it was given alone', () => {
    const points = Object.freeze([Object.freeze(at(1, 2)), Object.freeze(at(3, 4))])
    const strokes = Object.freeze([Object.freeze({ points, closed: true, pen: 0 })])
    expect(() => write({ strokes, info: { dryRun: true } })).not.toThrow()
  })

  test('copes with a single line of 300,000 points', () => {
    const points = Array.from({ length: 300_000 }, (_, i) => at((i % 1500) / 10, (i % 7) / 5))
    const started = performance.now()
    const text = write({ strokes: [{ points, closed: false, pen: 0 }] })
    expect(performance.now() - started).toBeLessThan(2000)
    expect(text.length).toBeGreaterThan(300_000 * 'G1 X1 Y1'.length)
  })
})

describe('one stroke', () => {
  test('goes through every point and names the speed only when drawing starts', () => {
    expect(drawnLines({ strokes: [open(at(10, 10), at(20, 10), at(20, 30.5))] })).toEqual([
      'G1 X10 Y25 F6000',
      'G1 Z12 F600',
      'G1 Y25.73 Z10 F600',
      'G1 X20 Y25.73 F1800',
      'G1 X20 Y46.23',
      'G1 Y45.5 Z12 F600',
      'G1 Z16 F600',
    ])
  })

  test('returns to its first point when closed, and lifts there', () => {
    expect(drawnLines({ strokes: [loop(at(10, 10), at(20, 10), at(20, 30))] })).toEqual([
      'G1 X10 Y25 F6000',
      'G1 Z12 F600',
      'G1 Y25.73 Z10 F600',
      'G1 X20 Y25.73 F1800',
      'G1 X20 Y45.73',
      'G1 X10 Y25.73',
      'G1 Y25 Z12 F600',
      'G1 Z16 F600',
    ])
  })

  const DOT = ['G1 X10 Y25 F6000', 'G1 Z12 F600', 'G1 Y25.73 Z10 F600', 'G1 Y25 Z12 F600', 'G1 Z16 F600']

  test.each([
    ['one point', open(at(10, 10))],
    ['one point marked closed', loop(at(10, 10))],
    ['points that all round to the same place', open(at(10, 10), at(10.004, 9.999), at(9.996, 10.001))],
  ])('is a dot without a draw move for %s', (_name, stroke) => {
    expect(drawnLines({ strokes: [stroke] })).toEqual(DOT)
  })

  test('skips a point that rounds to the one before, and still names the speed once', () => {
    const drawn = drawnLines({ strokes: [open(at(10, 10), at(10.004, 10), at(20, 10), at(20.001, 10), at(30, 10))] })
    expect(drawn.slice(3, -2)).toEqual(['G1 X20 Y25.73 F1800', 'G1 X30 Y25.73'])
  })

  test('does not return to a first point it is already standing on', () => {
    const drawn = drawnLines({ strokes: [loop(at(10, 10), at(20, 10), at(10.001, 10))] })
    expect(drawn.slice(3, -2)).toEqual(['G1 X20 Y25.73 F1800', 'G1 X10 Y25.73'])
  })

  test('writes nothing for a stroke without points', () => {
    expect(drawnLines({ strokes: [open(), loop()] })).toEqual([])
  })

  test('starts every stroke with its own travel and speeds', () => {
    const drawn = drawnLines({ strokes: [open(at(0, 0), at(5, 0)), open(at(5, 9), at(0, 9))] })
    expect(drawn).toHaveLength(12)
    expect(drawn.filter((line) => line.endsWith('F6000'))).toEqual(['G1 X0 Y15 F6000', 'G1 X5 Y24 F6000'])
    expect(drawn.filter((line) => line.endsWith('F1800'))).toEqual(['G1 X5 Y15.73 F1800', 'G1 X0 Y24.73 F1800'])
  })

  test('adds the corner of the sheet, subtracts the x offset and adds the y offset', () => {
    const changes = { paper: { originX: 16, originY: 3 }, profile: { penOffset: { x: 2.5, y: -4 } } }
    expect(drawnLines({ ...changes, strokes: [open(at(10, 20))] })[0]).toBe('G1 X23.5 Y19 F6000')
  })

  test('uses the heights and speeds of the profile', () => {
    const profile = { contactZ: 11.25, drawSpeed: 12.5, travelSpeed: 80, leanDeg: 45 }
    expect(drawnLines({ profile, strokes: [open(at(10, 10), at(20, 10))] })).toEqual([
      'G1 X10 Y25 F4800',
      'G1 Z11.25 F600',
      'G1 Y27 Z9.25 F600',
      'G1 X20 Y27 F750',
      'G1 Y25 Z11.25 F600',
      'G1 Z15.25 F600',
    ])
  })
})

describe('numbers in the file', () => {
  test.each([
    ['a tiny number', 1e-7, 'X0'],
    ['a tiny negative number', -1e-7, 'X0'],
    ['a negative number that rounds to zero', -0.004, 'X0'],
    ['a negative number', -5.25, 'X-5.25'],
    ['a negative fraction', -0.05, 'X-0.05'],
    ['a sum with a long tail', 0.1 + 0.2, 'X0.3'],
    ['a round hundred', 100, 'X100'],
    ['a number with more digits than the file keeps', 33.33333, 'X33.33'],
    ['an absurdly large number', 1e20, 'X100000000000000000000'],
  ])('%s is written in plain digits', (_name, x, word) => {
    expect(drawnLines({ strokes: [open(at(x, 10))] })[0]).toBe(`G1 ${word} Y25 F6000`)
  })

  test.each([Number.NaN, Infinity, -Infinity, 1e21])('%s is refused instead of written', (x) => {
    expect(() => write({ strokes: [open(at(10, 10), at(x, 10))] })).toThrow(RangeError)
  })

  test.each<[string, Changes]>([
    ['the paper', { paper: { originX: Number.NaN } }],
    ['the profile', { profile: { contactZ: Number.NaN } }],
    ['the time estimate', { info: { seconds: Number.NaN } }],
  ])('a number missing from %s is refused as well', (_name, changes) => {
    expect(() => write(changes)).toThrow(RangeError)
  })

  test('never contain the letter that would feed filament', () => {
    const awkward = [1e-7, -1e-9, 5e-324, 1e20, 123456789.987654, -0]
    const strokes = awkward.map((value) => open(at(value, -value), at(-value, value)))
    expect(commands(write({ strokes })).filter((line) => /[et]/i.test(line))).toEqual([])
  })
})

describe('the name of the drawing', () => {
  const harmless = write({ strokes: [open(at(1, 1))] })
  const BREAKS = ['\n', '\r', '\r\n', '\v', '\f', '\u0085', '\u2028', '\u2029', '\0', '\u001b', '\u009b', '\u202e']

  test.each(BREAKS.map((text) => [JSON.stringify(text), text]))('cannot leave its comment through %s', (_name, text) => {
    const name = `x${text}M104 S250${text}`
    const written = write({ strokes: [open(at(1, 1))], info: { name } })
    expect(written).toContain('\n; Drawing: x M104 S250\n')
    expect(written.split('\n')).toHaveLength(harmless.split('\n').length)
    expect(commands(written)).toEqual(commands(harmless))
  })

  test('cannot leave through the date either', () => {
    const written = write({ strokes: [open(at(1, 1))], info: { date: '2026\nM104 S250\u2028G28' } })
    expect(written).toContain('\n; Date: 2026 M104 S250 G28\n')
    expect(commands(written)).toEqual(commands(harmless))
  })

  test('keeps Hebrew and drops the space around it', () => {
    expect(write({ info: { name: '  חתול   שחור\t.svg ' } })).toContain('\n; Drawing: חתול שחור .svg\n')
  })

  test('is cut at 80 characters without breaking one in half', () => {
    expect(write({ info: { name: 'a'.repeat(5000) } })).toContain(`\n; Drawing: ${'a'.repeat(80)}\n`)
    expect(write({ info: { name: '\u{1F58A}'.repeat(100) } })).toContain(`\n; Drawing: ${'\u{1F58A}'.repeat(80)}\n`)
  })

  test('is not treated as a template or as a height', () => {
    const name = 'G1 Z5 {travelZ}'
    expect(write({ info: { name, dryRun: true } })).toContain(`\n; Drawing: ${name}\n`)
  })
})

describe('templates', () => {
  const withTemplates = (startTemplate: string, endTemplate = 'END'): string =>
    withoutHeader(write({ profile: { startTemplate, endTemplate, contactZ: 13.5 } }))

  test('get the travel height wherever they ask for it', () => {
    expect(withTemplates('G1 Z{travelZ} F600 ; {travelZ}', 'G1 Z{travelZ}')).toBe(
      'G1 Z17.5 F600 ; 17.5\nG1 Z17.5\n',
    )
  })

  test('bring the bed forward to 10 mm from the end it has in the profile, at the travel speed', () => {
    const ending = (profile: Partial<Profile>): readonly string[] => commands(write({ profile })).slice(-5, -3)
    expect(ending({})).toEqual(['G1 Y170 F6000', 'M400'])
    expect(ending({ bed: { x: 180, y: 150 }, travelSpeed: 45 })).toEqual(['G1 Y140 F2700', 'M400'])
  })

  test.each(['G1 Y{endY}', 'G1 F{travelF}'])('get no other value than the travel height at the start: %s', (line) => {
    expect(withTemplates(line)).toBe(`${line}\nEND\n`)
  })

  test.each(['G1 Z{contactZ}', 'G1 Z{TravelZ}', 'G1 Z{ travelZ }', 'G1 Z{}', 'G1 Z{constructor}', 'G1 Z$&'])(
    'keep %s as it is, for the safety check to refuse',
    (line) => {
      expect(withTemplates(line)).toBe(`${line}\nEND\n`)
    },
  )

  test.each(['M104 S250', 'G28 X', 'G1 E5', 'T0', 'G91', 'g1 z1', '  G1  Z1', 'G1 Z1\0', 'M400 U1 )('])(
    'are never repaired: %j is written as it stands',
    (line) => {
      expect(withTemplates(line)).toBe(`${line}\nEND\n`)
    },
  )

  test('cannot hide a command behind an old Mac or Windows line end', () => {
    expect(withTemplates('G28 ; home\rM104 S250 ; hot\r\nG1 Z30')).toBe(
      'G28 ; home\nM104 S250 ; hot\nG1 Z30\nEND\n',
    )
  })

  test('that end in a comment do not swallow the line after them', () => {
    const text = write({ strokes: [open(at(1, 1))], profile: { startTemplate: 'G21 ; mm', endTemplate: 'M400 ; end' } })
    expect(commands(text).slice(0, 2)).toEqual(['G21', 'G1 X1 Y16 F6000'])
    expect(commands(text).at(-1)).toBe('M400')
  })
})

describe('a dry run', () => {
  const strokes = [loop(at(65, 55), at(115, 55), at(115, 105)), open(at(90, 80))]
  const real = write({ strokes })
  const dry = write({ strokes, info: { dryRun: true } })
  const HEIGHT = /Z(-?[\d.]+)/

  test('says so in the header', () => {
    expect(dry).toContain('\n; DRY RUN: every height below is 10 mm above the real file\n')
    expect(real).not.toContain('DRY RUN')
  })

  test('raises every height by 10 mm and changes nothing else', () => {
    const heights = (text: string): readonly number[] =>
      commands(text).flatMap((line) => HEIGHT.exec(line)?.slice(1).map(Number) ?? [])
    const besidesHeights = (text: string): readonly string[] => commands(text).map((line) => line.replace(HEIGHT, 'Z'))

    expect(besidesHeights(dry)).toEqual(besidesHeights(real))
    expect(heights(dry)).toEqual(heights(real).map((z) => z + 10))
  })

  test('raises the templates too, but not their comments', () => {
    const profile = { startTemplate: 'G1 Z{travelZ} F600 ; to Z16', endTemplate: ';G1 Z1\nG0 Z40' }
    expect(withoutHeader(write({ profile, info: { dryRun: true } }))).toBe(
      'G1 Z26 F600 ; to Z16\n;G1 Z1\nG0 Z50\n',
    )
  })
})
