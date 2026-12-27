import { describe, expect, test } from 'vitest'
import type { Violation } from '../core/types'
import { RULE_COUNT } from '../validate'
import { CHECKS, describeViolation } from './checks'

const violation = (code: string, values: Violation['values'] = {}): Violation => ({ rule: 1, line: 3, message: 'plain English', code, values })

test('every rule of the safety check has a name', () => {
  expect(CHECKS.rules).toHaveLength(RULE_COUNT)
  expect(CHECKS.rules.every((name) => name.length > 0)).toBe(true)
})

describe('describeViolation', () => {
  test.each([
    ['too-low', { z: 7.5, min: 8 }, 'The nozzle goes down to 7.5 mm. The lowest height allowed is 8 mm.'],
    ['tip-off-paper', { x: 127.5, y: 49 }, 'The pen is down at X 127.5, Y 49 mm, outside the sheet or the bed.'],
    ['nozzle-out-of-bed', { axis: 'X', value: -3, max: 180 }, 'The nozzle goes to X -3 mm, outside the range from 0 to 180 mm.'],
  ] as const)('fills in the values of %s', (code, values, sentence) => {
    expect(describeViolation(violation(code, values))).toBe(sentence)
  })

  test('shows a value it was not given as a question mark', () => {
    expect(describeViolation(violation('end-too-low', { min: 40 }))).toContain('at ? mm')
  })

  test.each(['brand-new-code', 'constructor', 'toString'])('keeps the sentence of the checker for the unknown code %s', (code) => {
    expect(describeViolation(violation(code))).toBe('plain English')
  })

  test('does not read the text of a file as a pattern', () => {
    expect(describeViolation(violation('heating', { text: "M104 S$& {min} $'" }))).toContain("M104 S$& {min} $'")
  })
})
