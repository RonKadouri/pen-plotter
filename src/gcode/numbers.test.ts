import { describe, expect, test } from 'vitest'
import { formatNumber, roundToHundredth } from './numbers'

describe('formatNumber', () => {
  test.each([
    [0, '0'],
    [-0, '0'],
    [16, '16'],
    [100, '100'],
    [95.7279, '95.73'],
    [95.7, '95.7'],
    [0.01, '0.01'],
    [-0.01, '-0.01'],
    [0.005, '0.01'],
    [-0.005, '-0.01'],
    [0.0049, '0'],
    [-0.0049, '0'],
    [1e-300, '0'],
    [179.999, '180'],
    [-179.999, '-180'],
  ])('%d is written %s', (value, text) => {
    expect(formatNumber(value)).toBe(text)
  })

  test('has one spelling: a plain decimal that reads back within half a hundredth', () => {
    const values = Array.from({ length: 5000 }, (_, i) => (i - 2500) * 0.0737 + i ** 2 / 9973)
    for (const value of values) {
      const text = formatNumber(value)
      expect(text).toMatch(/^(?!-0$)-?(0|[1-9]\d*)(\.\d?[1-9])?$/)
      expect(Math.abs(Number(text) - value)).toBeLessThanOrEqual(0.005 + 1e-9)
    }
  })

  test.each([Number.NaN, Infinity, -Infinity, 1e21, -1e300])('%d cannot be written', (value) => {
    expect(() => formatNumber(value)).toThrow(RangeError)
  })
})

describe('roundToHundredth', () => {
  test('gives a plain zero, never minus zero', () => {
    expect(Object.is(roundToHundredth(-0.001), 0)).toBe(true)
  })
})
