import { describe, expect, test } from 'vitest'
import { keepSheet, storedSheets } from './sheetStorage'

const memory = (entries: readonly (readonly [string, string])[] = []): Pick<Storage, 'getItem' | 'setItem'> => {
  const values = new Map(entries)
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => void values.set(key, value) }
}

const SHEET = { width: 105, height: 148, originX: 38.5, originY: -2 }

describe('the sheet kept in the browser', () => {
  test('comes back where it was, for each printer', () => {
    const storage = memory()
    const a1 = { width: 256, height: 240, originX: 0, originY: 0 }
    expect(keepSheet('a1-mini', SHEET, () => storage)).toBe(true)
    expect(keepSheet('a1', a1, () => storage)).toBe(true)
    expect(storedSheets(() => storage)).toEqual({ 'a1-mini': SHEET, a1 })
  })

  test('is unknown on a first visit', () => {
    expect(storedSheets(memory)).toEqual({})
  })

  test.each([
    ['cut off', '{"width":'],
    ['empty', 'null'],
    ['without a side', JSON.stringify({ ...SHEET, height: undefined })],
    ['with a side as text', JSON.stringify({ ...SHEET, width: '105' })],
    ['too small', JSON.stringify({ ...SHEET, width: 1 })],
    ['too large', JSON.stringify({ ...SHEET, height: 5000 })],
    ['beside the bed', JSON.stringify({ ...SHEET, originX: 181 })],
    ['in front of the bed', JSON.stringify({ ...SHEET, originY: -149 })],
  ])('is unknown when what was kept is %s', (_name, text) => {
    expect(storedSheets(() => memory([['pen-plotter.sheet.a1-mini', text]]))).toEqual({})
  })

  test('has positions as fine as the page shows them', () => {
    const text = JSON.stringify({ ...SHEET, originX: 38.123456 })
    expect(storedSheets(() => memory([['pen-plotter.sheet.a1-mini', text]]))).toEqual({ 'a1-mini': { ...SHEET, originX: 38.12 } })
  })

  test('says so when the browser refuses to keep it', () => {
    const refuse = (): never => {
      throw new DOMException('denied', 'SecurityError')
    }
    expect(storedSheets(refuse)).toEqual({})
    expect(keepSheet('a1-mini', SHEET, refuse)).toBe(false)
  })
})
