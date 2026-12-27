import { describe, expect, test } from 'vitest'
import type { SubPath } from '../core/types'
import { LETTER_HEIGHT, LETTER_NIB, setWord } from './letters'

const xOf = (path: SubPath): number => path.start.x

describe('setWord', () => {
  test.each(['פלוטר', 'שלום', 'plotter'])('can write %s', (word) => {
    const { lines, width } = setWord(word)
    expect(lines.length).toBeGreaterThanOrEqual(word.length)
    expect(width).toBeGreaterThan(word.length * 2)
  })

  test('puts the first Hebrew letter on the right', () => {
    const [last, first] = setWord('רו').lines
    expect(xOf(first as SubPath)).toBeGreaterThan(xOf(last as SubPath))
    // The last letter in reading order is the narrow one, and it stands at the left end.
    expect(xOf(last as SubPath)).toBe(0)
    expect(setWord('רו').width).toBeCloseTo(3 + 2.1 + 6.6)
  })

  test('puts the first Latin letter on the left', () => {
    const [first, second] = setWord('lr').lines
    expect(xOf(first as SubPath)).toBe(0)
    expect(xOf(second as SubPath)).toBeGreaterThan(0)
  })

  test('leaves no gap after the last letter', () => {
    expect(setWord('ם').width).toBeCloseTo(7.6)
  })

  test('keeps the body of a letter within its height, nib included', () => {
    const [stroke] = setWord('ו').lines
    const end = stroke?.segments.at(-1)
    expect(end?.to.y).toBeCloseTo(LETTER_HEIGHT - LETTER_NIB)
  })

  test('refuses a letter it cannot draw, instead of leaving a hole', () => {
    expect(() => setWord('plotter!')).toThrow('No ribbon letter for "!"')
  })
})
