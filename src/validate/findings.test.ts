import { describe, expect, test } from 'vitest'
import { finding, orUnknown, rounded, toViolation } from './findings'
import type { FindingCode } from './findings'

/** The interface translates a violation by its code and values, so these may not change on their own. */
const AGREED: ReadonlyArray<[code: FindingCode, rule: number, values: readonly string[]]> = [
  ['command-not-allowed', 1, ['text']],
  ['bad-syntax', 1, ['text']],
  ['bad-parameter', 1, ['text']],
  ['lower-case', 1, ['text']],
  ['missing-units', 1, []],
  ['missing-absolute', 1, []],
  ['filament', 2, ['text']],
  ['heating', 3, ['text']],
  ['fan', 4, ['text']],
  ['homing-missing', 5, []],
  ['homing-repeated', 5, []],
  ['homing-after-pause', 5, []],
  ['homing-after-move', 5, []],
  ['homing-partial', 5, ['text']],
  ['first-move-not-lift', 6, ['text']],
  ['descent-before-pause', 7, ['z']],
  ['pause-missing', 7, []],
  ['too-low', 8, ['z', 'min']],
  ['ink-height', 8, ['z', 'draw']],
  ['contact-out-of-range', 8, ['z', 'min', 'max']],
  ['low-travel', 9, ['z', 'min']],
  ['nozzle-out-of-bed', 10, ['axis', 'value', 'max']],
  ['tip-off-paper', 11, ['x', 'y']],
  ['tip-at-clips', 11, ['x', 'min', 'max']],
  ['position-unknown', 11, []],
  ['draw-too-fast', 12, ['speed', 'max']],
  ['travel-too-fast', 12, ['speed', 'max']],
  ['speed-missing', 12, []],
  ['end-too-low', 13, ['z', 'min']],
]

describe('toViolation', () => {
  test.each(AGREED)('%s belongs to rule %i and has a sentence with these values: %j', (code, rule, names) => {
    const values = Object.fromEntries(names.map((name, index) => [name, 101 + index]))
    const { message, ...rest } = toViolation(finding(code, values), 7)
    expect(rest).toEqual({ rule, line: 7, code, values })
    expect(message).toMatch(/^[A-Z][^{}]+$/)
    expect(message).not.toContain('undefined')
    for (const value of Object.values(values)) expect(message).toContain(String(value))
  })

  test('puts text from the file into the sentence exactly as it is', () => {
    const text = "$& {line} $1 $'"
    expect(toViolation(finding('fan', { text }), 1).message).toBe(`The fan may only be switched off, with S0: ${text}`)
  })
})

describe('numbers for people', () => {
  test('are rounded to a hundredth, and zero has no sign', () => {
    expect(rounded(66.666_666)).toBe(66.67)
    expect(rounded(-0.004)).toBe(0)
  })

  test.each([NaN, Infinity, -Infinity])('%d is shown as a question mark', (value) => {
    expect(orUnknown(value)).toBe('?')
    expect(rounded(value)).toBe('?')
  })

  test('so is a number that is missing', () => {
    expect(orUnknown(null)).toBe('?')
    expect(orUnknown(0)).toBe(0)
  })
})
