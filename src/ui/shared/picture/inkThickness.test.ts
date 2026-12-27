import { describe, expect, test } from 'vitest'
import { thickShare } from './inkThickness'

/** Rows of characters, `#` for ink. */
function shareOf(thickness: number, ...rows: readonly string[]): number {
  const [text, width] = [rows.join(''), rows[0]?.length ?? 0]
  return thickShare({ width, height: rows.length, data: new Uint8Array(text.length) }, (at) => text[at] === '#', thickness)
}

describe('thickShare', () => {
  test('takes the short way through a line for its thickness, whichever way it runs', () => {
    expect(shareOf(2, '#####', '.....')).toBe(0)
    expect(shareOf(2, '#.', '#.', '#.')).toBe(0)
    expect(shareOf(2, '#####', '#####')).toBe(1)
  })

  test('counts the solid part of ink that is both', () => {
    expect(shareOf(3, '###....', '#######', '###....')).toBeCloseTo(9 / 13)
  })

  test('is nothing where there is no ink, and does not run on from one row into the next', () => {
    expect(shareOf(1, '...', '...')).toBe(0)
    expect(shareOf(3, '..##', '##..')).toBe(0)
  })
})
