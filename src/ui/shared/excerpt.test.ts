import { describe, expect, test } from 'vitest'
import { excerpt } from './excerpt'

describe('excerpt', () => {
  const lines = Array.from({ length: 40 }, (_, i) => (i === 24 ? 'M400 U1' : `line ${i + 1}`))

  test('shows the line in question with its neighbours and their real numbers', () => {
    const shown = excerpt(lines, 20, 9)
    expect(shown).toHaveLength(9)
    expect(shown[0]).toEqual({ number: 16, text: 'line 16' })
    expect(shown.some(({ number, text }) => number === 20 && text === 'line 20')).toBe(true)
  })

  test('stays inside the file at both ends', () => {
    expect(excerpt(lines, 1, 9)[0]?.number).toBe(1)
    expect(excerpt(lines, 40, 9).at(-1)?.number).toBe(40)
    expect(excerpt(lines.slice(0, 4), 2, 9)).toHaveLength(4)
  })

  test('shows the lines around the pause when nothing is wrong', () => {
    expect(excerpt(lines, null, 9).some(({ text }) => text === 'M400 U1')).toBe(true)
  })
})
