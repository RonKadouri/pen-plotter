import { describe, expect, test } from 'vitest'
import { parseAlpha, parsePaint } from './paint'

const RED = { kind: 'color', color: { lowest: 0, alpha: 1 } }
const NONE = { kind: 'none' }

describe('parsePaint', () => {
  test.each([
    ['none', NONE],
    [' NONE ', NONE],
    ['red', RED],
    ['currentColor', { kind: 'current' }],
    ['url(#a)', { kind: 'server', href: '#a', fallback: NONE }],
    ['url( "#A b" )', { kind: 'server', href: '#A b', fallback: NONE }],
    ["url('#a') none", { kind: 'server', href: '#a', fallback: NONE }],
    ['url(#a) red', { kind: 'server', href: '#a', fallback: RED }],
    ['url(#a) currentColor', { kind: 'server', href: '#a', fallback: { kind: 'current' } }],
    ['url( #a ) ', { kind: 'server', href: '#a', fallback: NONE }],
    ['url(other.svg#a)', { kind: 'server', href: 'other.svg#a', fallback: NONE }],
  ])('reads %j', (text, expected) => {
    expect(parsePaint(text)).toEqual(expected)
  })

  test.each(['', 'bogus', 'url(#a) bogus', 'url(#a', 'red blue', 'context-fill'])('refuses %j', (text) => {
    expect(parsePaint(text)).toBeNull()
  })

  test('gives up at once on an address that never ends', () => {
    expect(parsePaint(`url(${' '.repeat(100_000)}#a`)).toBeNull()
  })
})

describe('parseAlpha', () => {
  test.each([
    ['0', 0],
    ['.5', 0.5],
    ['50%', 0.5],
    ['0%', 0],
    ['0.0', 0],
    ['-1', 0],
    ['250%', 1],
  ])('reads %s', (text, expected) => {
    expect(parseAlpha(text)).toBe(expected)
  })

  test.each(['', 'abc', '1px', 'none'])('refuses %j', (text) => {
    expect(parseAlpha(text)).toBeNull()
  })
})
