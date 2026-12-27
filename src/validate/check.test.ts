import { describe, expect, test } from 'vitest'
import {
  check,
  CONTEXT,
  DRY_RUN_FILE,
  found,
  FULL_SHEET,
  OTHER_PENS,
  SPEC_FILE,
  specFileFor,
  withInserted,
  withLines,
  withPaper,
  withProfile,
} from './fixtures'
import type { Found } from './fixtures'
import { checkSafety, RULE_COUNT } from './index'
import type { SafetyContext } from './index'

describe('files that may be saved', () => {
  test('the example from the spec', () => {
    expect(checkSafety(SPEC_FILE, CONTEXT)).toEqual([])
  })

  test.each([
    ['with Windows line ends', SPEC_FILE.replaceAll('\n', '\r\n')],
    ['with old Mac line ends', SPEC_FILE.replaceAll('\n', '\r')],
    ['with no comments', SPEC_FILE.replace(/ *;.*/g, '')],
    ['raised by 10 mm for a dry run', DRY_RUN_FILE],
    ['with a timed pause', withLines({ 9: 'M400 S60' })],
    ['with quick moves at travel height', withLines({ 11: 'G0 X60 Y95 F9000', 18: 'G0 Y170 F9000' })],
    ['with nothing drawn', withLines({ 11: '', 12: '', 13: '', 14: '', 15: '', 16: '' })],
    ['with a dot', withLines({ 14: '' })],
    ['with a line of several points', withInserted(14, 'G1 X95 Y100', 'G1 X90 Y95.73')],
    ['with the speed on a line of its own', withLines({ 14: 'G1 F3600', 15: 'G1 X90\nG1 Y95 Z12 F600' })],
  ])('%s', (_name, text) => {
    expect(check(text)).toEqual([])
  })

  test.each(OTHER_PENS)('for another pen: %j', (changes) => {
    const context = withProfile(changes)
    expect(check(specFileFor(context.profile), context)).toEqual([])
  })

  test('on a sheet that covers part of the bed', () => {
    expect(check(SPEC_FILE, withPaper({ width: 105, height: 148, originX: 50, originY: 10 }))).toEqual([])
  })
})

describe('a command in small letters', () => {
  test.each([
    ['the lift after homing', 7, 'g1 z30 f600'],
    ['the pen going up', 16, 'G1 z16 F600'],
    ['the pause', 9, 'm400 u1'],
  ])('is refused, because a printer may skip it: %s', (_name, line, text) => {
    expect(check(withLines({ [line]: text }))).toEqual([found(1, line, 'lower-case', { text })])
  })

  test('is found on every line of a file, and never in a comment', () => {
    const lines = check(SPEC_FILE.replace(/^[^;\n]+/gm, (command) => command.toLowerCase())).map(({ code, line }) => `${line}:${code}`)
    expect(lines).toEqual(Array.from({ length: 22 }, (_, i) => `${i + 1}:lower-case`))
  })
})

describe('one broken file for each rule', () => {
  const line14 = 'G1 X90 Y95.73'
  const small = withPaper({ width: 70, originX: 15 })
  const BROKEN: ReadonlyArray<[rule: number, name: string, text: string, context: SafetyContext, expected: Found[]]> = [
    [1, 'a command that is not on the list', withLines({ 19: 'M84' }), CONTEXT, [
      found(1, 19, 'command-not-allowed', { text: 'M84' }),
    ]],
    [2, 'filament', withLines({ 14: `${line14} E5 F1800` }), CONTEXT, [
      found(2, 14, 'filament', { text: `${line14} E5 F1800` }),
    ]],
    [3, 'a hot nozzle', withLines({ 3: 'M104 S200 ; hot' }), CONTEXT, [
      found(3, 3, 'heating', { text: 'M104 S200' }),
    ]],
    [4, 'a running fan', withLines({ 8: 'M106 P1 S255' }), CONTEXT, [
      found(4, 8, 'fan', { text: 'M106 P1 S255' }),
    ]],
    [5, 'no homing', withLines({ 6: '' }), CONTEXT, [
      found(5, 0, 'homing-missing'),
    ]],
    [6, 'a low first lift', withLines({ 7: 'G1 Z29.9 F600' }), CONTEXT, [
      found(6, 7, 'first-move-not-lift', { text: 'G1 Z29.9 F600' }),
    ]],
    [7, 'a descent before the pause', withLines({ 8: 'G1 Z14 F600' }), CONTEXT, [
      found(7, 8, 'descent-before-pause', { z: 14 }),
    ]],
    [8, 'a height below the minimum', withLines({ 13: 'G1 Y96.46 Z7.99 F600' }), CONTEXT, [
      found(8, 13, 'too-low', { z: 7.99, min: 8 }),
      found(8, 14, 'ink-height', { z: 7.99, draw: '10' }),
      found(8, 15, 'ink-height', { z: 7.99, draw: '10' }),
      found(8, 16, 'ink-height', { z: 7.99, draw: '10' }),
    ]],
    [9, 'a quick move at drawing height', withLines({ 14: 'G0 X90 F1800' }), CONTEXT, [
      found(9, 14, 'low-travel', { z: 10, min: 16 }),
    ]],
    [10, 'a nozzle past the bed', withLines({ 18: 'G1 Y180.01 F6000' }), CONTEXT, [
      found(10, 18, 'nozzle-out-of-bed', { axis: 'Y', value: 180.01, max: 180 }),
    ]],
    [11, 'a line that runs off the sheet', SPEC_FILE, small, [
      found(11, 14, 'tip-off-paper', { x: 75, y: 80 }),
      found(11, 15, 'tip-off-paper', { x: 75, y: 80 }),
      found(11, 16, 'tip-off-paper', { x: 75, y: 80 }),
    ]],
    [12, 'travel that is too fast', withLines({ 11: 'G1 X60 Y95 F9060' }), CONTEXT, [
      found(12, 11, 'travel-too-fast', { speed: 151, max: 150 }),
    ]],
    [13, 'a low ending', withLines({ 17: 'G1 Z39.9 F600' }), CONTEXT, [
      found(13, 17, 'end-too-low', { z: 39.9, min: 40 }),
    ]],
  ]

  test.each(BROKEN)('rule %i: %s', (_rule, _name, text, context, expected) => {
    expect(check(text, context)).toEqual(expected)
  })

  test('no rule is left out', () => {
    expect(BROKEN.map(([rule]) => rule)).toEqual(Array.from({ length: RULE_COUNT }, (_, index) => index + 1))
  })
})

describe('rule 1: the wording of a line', () => {
  test.each([
    ['%', 'bad-syntax'],
    ['M400 P5', 'bad-parameter'],
    ['M18', 'command-not-allowed'],
  ])('%s is refused as %s', (text, code) => {
    expect(check(withLines({ 19: text }))).toEqual([found(1, 19, code, { text })])
  })
})

describe('rule 1: units and absolute positions', () => {
  test.each([
    [1, 'missing-units'],
    [2, 'missing-absolute'],
  ])('line %i may not be left out', (line, code) => {
    expect(check(withLines({ [line]: '' }))).toEqual([found(1, 0, code)])
  })

  test.each([
    [1, 'G21', 'missing-units'],
    [2, 'G90', 'missing-absolute'],
  ])('line %i may not come after the first movement', (line, command, code) => {
    expect(check(withLines({ [line]: '', 8: command }))).toEqual([found(1, 7, code)])
  })

  test('they may come after homing, and once more later on', () => {
    expect(check(withLines({ 1: '', 2: '', 6: 'G28\nG21\nG90' }))).toEqual([])
    expect(check(withLines({ 19: 'G21\nG90' }))).toEqual([])
  })

  test('a movement on the very first line comes before them, and before homing', () => {
    expect(check(`G1 Z40 F600\n${SPEC_FILE}`)).toEqual([
      found(1, 1, 'missing-units'),
      found(1, 1, 'missing-absolute'),
      found(5, 7, 'homing-after-move'),
    ])
  })

  test('they are not missed in a file that never moves', () => {
    expect(check('G21\nG90\nG28')).toEqual([
      found(7, 0, 'pause-missing'),
      found(13, 0, 'end-too-low', { z: '?', min: 40 }),
    ])
  })
})

describe('rule 5: homing', () => {
  const codesOf = (text: string, line: number): readonly string[] =>
    check(text)
      .filter((violation) => violation.line === line && violation.rule === 5)
      .map((violation) => violation.code)

  test('twice is refused', () => {
    expect(check(withLines({ 5: 'G28' }))).toEqual([found(5, 6, 'homing-repeated')])
  })

  test('after the pause is refused, because the pen is down by then', () => {
    const text = withLines({ 6: 'M400 U1', 7: 'G28', 8: 'G1 Z30 F600', 9: '' })
    expect(check(text)).toEqual([found(5, 7, 'homing-after-pause')])
  })

  test('after a movement is refused', () => {
    expect(codesOf(withLines({ 5: 'G1 Z30 F600' }), 6)).toEqual(['homing-after-move'])
  })

  test('at the end of the file breaks every part of the rule', () => {
    const codes = codesOf(withLines({ 19: 'G28' }), 19)
    expect(codes).toEqual(['homing-repeated', 'homing-after-pause', 'homing-after-move'])
  })

  test('of some axes only is refused', () => {
    expect(check(withLines({ 6: 'G28 X Y' }))).toEqual([found(5, 6, 'homing-partial', { text: 'G28 X Y' })])
  })

  test('in a comment is no homing', () => {
    expect(check(withLines({ 6: '; G28' }))).toEqual([found(5, 0, 'homing-missing')])
  })
})

describe('rule 6: the lift after homing', () => {
  test.each(['G1 X0 Z30 F600', 'G1 Y0 Z30 F600', 'G1 X50 F600', 'G1 Z29.99 F600'])('%s is no lift', (line) => {
    expect(check(withLines({ 7: line }))).toContainEqual(found(6, 7, 'first-move-not-lift', { text: line }))
  })

  test('a line that only sets the speed does not count as the first movement', () => {
    expect(check(withLines({ 7: 'G1 F600\nG1 Z30' }))).toEqual([])
  })

  test('has to come before the pause: nobody can lower the pen with the nozzle at the bed', () => {
    expect(check(withLines({ 7: 'M400 U1', 9: 'G1 Z30 F600' }))).toEqual([
      found(6, 7, 'first-move-not-lift', { text: 'M400 U1' }),
    ])
  })
})

describe('rule 7: the pause', () => {
  test('may not be left out', () => {
    expect(check(withLines({ 9: '' }))).toEqual([
      found(7, 0, 'pause-missing'),
      found(7, 12, 'descent-before-pause', { z: 12 }),
      found(7, 13, 'descent-before-pause', { z: 10 }),
      found(7, 15, 'descent-before-pause', { z: 12 }),
    ])
  })

  test.each(['M400', 'M400 S59', 'M400 S0', '; M400 U1'])('is not "%s"', (line) => {
    expect(check(withLines({ 9: line }))).toContainEqual(found(7, 0, 'pause-missing'))
  })

  test('is missed even when nothing is drawn', () => {
    const text = withLines({ 9: '', 11: '', 12: '', 13: '', 14: '', 15: '', 16: '' })
    expect(check(text)).toEqual([found(7, 0, 'pause-missing')])
  })
})

describe('rule 13: the end', () => {
  test('a file that never lifts is refused at its last height', () => {
    expect(check(withLines({ 16: '', 17: '', 18: '' }))).toEqual([found(13, 15, 'end-too-low', { z: 12, min: 40 })])
  })

  test('a descent after the last lift is refused', () => {
    expect(check(withLines({ 19: 'G1 Z20 F600' }))).toEqual([found(13, 19, 'end-too-low', { z: 20, min: 40 })])
  })

  test('homing at the end leaves the height unknown', () => {
    expect(check(withLines({ 19: 'G28' }))).toContainEqual(found(13, 0, 'end-too-low', { z: '?', min: 40 }))
  })
})

describe('a profile or sheet with a value that is no number', () => {
  const { profile } = CONTEXT
  const broken: ReadonlyArray<[string, (value: number) => SafetyContext]> = [
    ['bed x', (x) => withProfile({ bed: { ...profile.bed, x } })],
    ['bed y', (y) => withProfile({ bed: { ...profile.bed, y } })],
    ['pen offset x', (x) => withProfile({ penOffset: { ...profile.penOffset, x } })],
    ['pen offset y', (y) => withProfile({ penOffset: { ...profile.penOffset, y } })],
    ['contact height', (contactZ) => withProfile({ contactZ })],
    ['lean', (leanDeg) => withProfile({ leanDeg })],
    ['sheet width', (width) => withPaper({ width })],
    ['sheet height', (height) => withPaper({ height })],
    ['sheet x', (originX) => withPaper({ originX })],
    ['sheet y', (originY) => withPaper({ originY })],
  ]
  /** What a damaged profile file could bring in, whatever the types say. */
  const notEvenNumbers = [undefined, null, '12'].map((value) => value as unknown as number)

  test.each(broken)('is refused, and never shown: %s', (_name, contextWith) => {
    for (const value of [NaN, Infinity, -Infinity, ...notEvenNumbers]) {
      const findings = check(SPEC_FILE, contextWith(value))
      expect(findings[0]?.line).toBe(0)
      const shown = findings.flatMap((finding) => Object.values(finding.values))
      expect(shown.filter((each) => typeof each !== 'string' && !Number.isFinite(each))).toEqual([])
    }
  })

  test('is refused even when the file draws nothing', () => {
    const text = withLines({ 11: '', 12: '', 13: '', 14: '', 15: '', 16: '' })
    expect(check(text, withPaper({ width: NaN }))).toEqual([found(11, 0, 'position-unknown')])
  })
})

describe('the list of findings', () => {
  test('an empty file breaks every rule about what must be there', () => {
    expect(check('')).toEqual([
      found(1, 0, 'missing-units'),
      found(1, 0, 'missing-absolute'),
      found(5, 0, 'homing-missing'),
      found(7, 0, 'pause-missing'),
      found(13, 0, 'end-too-low', { z: '?', min: 40 }),
    ])
  })

  test('is in file order, with the whole-file findings first', () => {
    const text = withLines({ 3: 'M104 S200', 9: '', 14: 'G1 X90 E5 F1800', 17: 'G1 Z39 F600', 20: 'M104 S1' })
    const lines = check(text).map((violation) => violation.line)
    expect(lines).toEqual([0, 3, 12, 13, 14, 15, 17, 20])
  })

  test('stops at 500 but keeps the whole-file findings', () => {
    const violations = check(Array.from({ length: 2000 }, () => 'M104 S200').join('\n'))
    expect(violations).toHaveLength(500)
    expect(violations.slice(0, 6).map((violation) => violation.line)).toEqual([0, 0, 0, 0, 0, 1])
    expect(violations.at(-1)?.line).toBe(495)
  })

  test('explains each finding in a sentence with its values filled in', () => {
    const text = withLines({ 3: 'M104 S200', 13: 'G1 Y96.64 Z7.5 F600' })
    expect(checkSafety(text, CONTEXT).map((violation) => violation.message)).toEqual([
      'The heaters may only be switched off, with S0 and nothing else: M104 S200',
      'The nozzle goes down to 7.5 mm. The lowest height allowed is 8 mm.',
      ...[14, 15, 16].map(() => 'The pen draws at 7.5 mm. It may draw at 10 mm only.'),
    ])
  })

  test('is the same every time, and nothing it was given is changed', () => {
    const profile = Object.freeze({ ...CONTEXT.profile })
    const context = Object.freeze({ profile, paper: Object.freeze({ ...FULL_SHEET }) })
    const text = withLines({ 13: 'G1 Z7 F600' })
    expect(checkSafety(text, context)).toEqual(checkSafety(text, context))
  })
})
