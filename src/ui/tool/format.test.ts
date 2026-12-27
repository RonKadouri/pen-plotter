import { describe, expect, test } from 'vitest'
import { dateToday, formatDuration, formatNumber, parseNumber } from './format'

describe('formatNumber', () => {
  test.each([
    [12, '12'],
    [12.5, '12.5'],
    [0.7279, '0.73'],
    [-0.001, '0'],
    [1000, '1000'],
  ])('writes %d as %s', (value, text) => {
    expect(formatNumber(value)).toBe(text)
  })

  test('takes the number of decimals', () => {
    expect(formatNumber(12.345, 1)).toBe('12.3')
    expect(formatNumber(12.345, 0)).toBe('12')
  })
})

describe('parseNumber', () => {
  test.each([
    ['12', 12],
    [' 12.5 ', 12.5],
    ['12,5', 12.5],
    ['-3', -3],
    ['.5', 0.5],
  ])('reads %s', (text, value) => {
    expect(parseNumber(text)).toBe(value)
  })

  test.each(['', ' ', '-', 'abc', '1e5', '1.2.3', 'Infinity', '0x10'])('refuses "%s"', (text) => {
    expect(parseNumber(text)).toBeNull()
  })
})

describe('formatDuration', () => {
  test.each([
    [0, '0:00'],
    [42.4, '0:42'],
    [59.6, '1:00'],
    [380, '6:20'],
    [3980, '1:06:20'],
  ])('writes %d seconds as %s', (seconds, text) => {
    expect(formatDuration(seconds)).toBe(text)
  })
})

describe('dateToday', () => {
  test('is the day where the person is, not in Greenwich', () => {
    expect(dateToday(new Date(2026, 11, 5, 0, 30))).toBe('2026-12-05')
  })
})
