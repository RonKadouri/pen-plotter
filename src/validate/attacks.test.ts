import { describe, expect, test } from 'vitest'
import { check, CONTEXT, SPEC_FILE, withInserted, withLines } from './fixtures'
import { traceToolpath } from './trace'

/** `line:code` for every finding, in order. */
const findingsIn = (text: string): readonly string[] => check(text).map(({ line, code }) => `${line}:${code}`)

describe('commands hidden from a careless reader', () => {
  test.each([
    ['a carriage return inside a comment', withLines({ 3: 'M104 S0 ; off\rM104 S250' }), ['4:heating']],
    ['a drawing name that carries a line break', `; name: x\nM104 S250\n${SPEC_FILE}`, ['2:heating']],
    ['homing after a carriage return, with the pen down', withLines({ 14: 'G1 X90 Y95.73 F1800 ; draw\rG28' }), [
      '15:homing-repeated',
      '15:homing-after-pause',
      '15:homing-after-move',
      '16:first-move-not-lift',
      '16:low-travel',
      '16:position-unknown',
      '17:ink-height',
    ]],
    ['a line separator that some editors break at', withLines({ 3: 'M104 S0 ; off\u2028M104 S250' }), ['3:bad-syntax']],
    ['a NUL that ends the comment for a C program', withLines({ 3: 'M104 S0 ; off\u0000M104 S250' }), ['3:bad-syntax']],
    ['a heater command with no space', withLines({ 3: 'M104S200' }), ['3:heating']],
    ['a heater command in lower case', withLines({ 3: 'm104 s200' }), ['3:heating']],
    ['a second command on the line', withLines({ 3: 'M104 S0 M140 S60' }), ['3:heating']],
    ['a heater that waits', withLines({ 3: 'M109 S0' }), ['3:command-not-allowed']],
    ['a repeated temperature', withLines({ 3: 'M104 S0 S200' }), ['3:heating']],
    ['a temperature split by a space', withLines({ 3: 'M104 S 200' }), ['3:heating']],
    ['a fan with no speed, which runs at full speed', withLines({ 5: 'M106 P1' }), ['5:fan']],
    ['a relative mode', withLines({ 19: 'G91' }), ['19:command-not-allowed']],
    ['a new origin', withLines({ 19: 'G92 Z0' }), ['19:command-not-allowed']],
    ['inches', withLines({ 1: 'G20' }), ['0:missing-units', '1:command-not-allowed']],
    ['an arc', withLines({ 14: 'G2 X90 Y95.73 I15 J0 F1800' }), ['14:command-not-allowed']],
  ])('%s', (_name, text, findings) => {
    expect(findingsIn(text)).toEqual(findings)
  })
})

describe('numbers that can be read in two ways', () => {
  test.each([
    ['a repeated height, high first', 'G1 Z16 Z9 F600', '16:bad-parameter'],
    ['a repeated height, low first', 'G1 Z9 Z16 F600', '16:bad-parameter'],
    ['a space inside', 'G1 Z1 6 F600', '16:bad-syntax'],
    ['Arabic digits', 'G1 Z\u0661\u0666 F600', '16:bad-syntax'],
    ['an exponent', 'G1 Z1.6e1 F600', '16:filament'],
    ['a leading zero', 'G1 Z016 F600', '16:bad-syntax'],
    ['a comma', 'G1 Z16,5 F600', '16:bad-syntax'],
    ['a sum', 'G1 Z8+8 F600', '16:bad-syntax'],
    ['a variable', 'G1 Z#1 F600', '16:bad-syntax'],
    ['no spaces', 'G1Z16F600', '16:bad-syntax'],
    ['a tab', 'G1\tZ16 F600', '16:bad-syntax'],
  ])('%s', (_name, line, finding) => {
    expect(findingsIn(withLines({ 16: line }))).toContain(finding)
  })
})

describe('movement that looks harmless', () => {
  const cutOff = SPEC_FILE.slice(0, SPEC_FILE.indexOf('G1 X90') + 'G1 X'.length)

  test.each([
    ['going down before the pause', withLines({ 8: 'G1 Z9 F600' }), ['8:descent-before-pause', '8:position-unknown']],
    ['a pause that is only a comment', withLines({ 9: '; M400 U1' }), ['0:pause-missing', '12:descent-before-pause']],
    ['a pause that is over in a second', withLines({ 9: 'M400 S1' }), ['0:pause-missing', '12:descent-before-pause']],
    ['a pause with a letter that only looks right', withLines({ 9: 'M400 \u017F60' }), ['0:pause-missing']],
    ['a slanted plunge', withLines({ 12: 'G1 X90 Z12 F600' }), ['12:low-travel']],
    ['a plunge from the first travel', withLines({ 11: 'G1 X60 Y95 Z12 F600' }), ['11:low-travel']],
    ['a lift too small for the next travel', withInserted(15, 'G1 Z13 F600', 'G1 X10 F600'), ['17:low-travel']],
    ['a descent past the paper into the bed', withLines({ 13: 'G1 Z0 F600' }), ['13:too-low']],
    ['a height below zero', withLines({ 13: 'G1 Z-5 F600' }), ['13:too-low']],
    ['a speed left over from travel', withLines({ 12: 'G1 Z12' }), ['12:draw-too-fast']],
    ['a file that never lifts at the end', withLines({ 16: '', 17: '', 18: '' }), ['15:end-too-low']],
    ['a file that comes down again at the very end', `${SPEC_FILE}G1 Z20 F600`, ['23:end-too-low']],
    ['a file cut off in the middle of a line', cutOff, ['13:end-too-low', '14:bad-syntax']],
  ])('%s', (_name, text, findings) => {
    expect(findingsIn(text)).toEqual(expect.arrayContaining([...findings]))
  })
})

/** For tests that do a lot of work: they need about a second, but the computer may be slow or busy. */
const PATIENT = { timeout: 20_000 }

describe('damage by a single character', () => {
  /** What a finger, a disk or an editor may leave behind. */
  const STRAY = [
    ...'0123456789 .-+;:,/\\*%(){}#$"\'ABCDEFGHIJKLMNOPQRSTUVWXYZxyz',
    ...'\t\r\n\0\u00A0\u200B\u2028\u0660\uFF10\u017F',
  ]

  /** Every text with one character left out, put in or replaced. */
  function* damaged(text: string): Generator<string> {
    for (let at = 0; at < text.length; at += 1) {
      const [before, after] = [text.slice(0, at), text.slice(at + 1)]
      yield before + after
      for (const stray of STRAY) {
        yield before + stray + text.slice(at)
        yield before + stray + after
      }
    }
  }

  /** The commands a printer finds when it ends a line at any of these characters. */
  const commandsOf = (text: string, lineEnd: RegExp): readonly string[] =>
    text
      .split(lineEnd)
      .map((line) => line.replace(/;[^]*/, '').trim().toUpperCase())
      .filter((line) => line !== '')

  /** To a printer, X60 and X60.00 are the same. */
  const tidy = (word: string): string =>
    /^[A-Z][-+.\d]+$/.test(word) ? `${word.charAt(0)}${Number.parseFloat(word.slice(1))}` : word

  /** A printer that looks for letters, and takes each one with the number behind it. */
  const readByLetters = (text: string): string =>
    commandsOf(text, /[\r\n\v\f\0\u0085\u2028\u2029]/)
      .map((line) => (line.replace(/\s/g, '').match(/[A-Z][-+.\d]*/g) ?? []).map(tidy).join(' '))
      .join('\n')

  /** A printer that looks for spaces, and takes each word as it comes. */
  const readByWords = (text: string): string =>
    commandsOf(text, /\r\n|\r|\n/)
      .map((line) => line.split(/\s+/).map(tidy).join(' '))
      .join('\n')

  const FILAMENT_HEAT_OR_FAN = /[ET]|^M1\d\d(?!.* S0(?: |$))/m

  test('never leaves a file that passes but that two printers read differently', PATIENT, () => {
    const withoutComments = SPEC_FILE.replace(/ *;.*/g, '')
    const passing = [...damaged(withoutComments)].filter((text) => check(text).length === 0)
    expect(passing.length).toBeGreaterThan(100)
    expect(passing.filter((text) => readByLetters(text) !== readByWords(text))).toEqual([])
    expect(passing.filter((text) => FILAMENT_HEAT_OR_FAN.test(readByLetters(text)))).toEqual([])
  })
})

describe('large files', () => {
  const POINTS = Array.from({ length: 95 }, (_, step) => {
    const x = 60 + ((step * 13) % 71) / 10
    const y = 96 + ((step * 29) % 67) / 10
    return `G1 X${x.toFixed(2)} Y${y.toFixed(2)} F1800`
  })
  const STROKE = ['G1 X60 Y95 F6000', 'G1 Z12 F600', 'G1 Y95.73 Z10 F600', ...POINTS, 'G1 Y95.7 F1800', 'G1 Y94.97 Z12 F600', 'G1 Z16 F600']
  /** 300,000 lines. */
  const LARGE_FILE = withInserted(16, `${STROKE.join('\n')}\n`.repeat(3000))
  /** More than ten times what each of these takes. */
  const LIMIT_MS = 4000

  const millisecondsFor = (work: () => void): number => {
    const start = performance.now()
    work()
    return performance.now() - start
  }

  test('are checked quickly', PATIENT, () => {
    expect(millisecondsFor(() => expect(check(LARGE_FILE)).toEqual([]))).toBeLessThan(LIMIT_MS)
  })

  test('are checked quickly when every line is broken', PATIENT, () => {
    const broken = 'G1 X9999 Y9999 Z1 E5 F99999\n'.repeat(100_000)
    expect(millisecondsFor(() => expect(check(broken)).toHaveLength(500))).toBeLessThan(LIMIT_MS)
  })

  test('are traced quickly', PATIENT, () => {
    expect(millisecondsFor(() => traceToolpath(LARGE_FILE, CONTEXT.profile))).toBeLessThan(LIMIT_MS)
  })
})
