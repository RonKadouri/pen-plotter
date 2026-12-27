import { describe, expect, test } from 'vitest'
import { parseLength, toMillimetres, toPixels } from './units'

const pixels = (text: string, percentBase = 0): number => {
  const length = parseLength(text)
  if (!length) throw new Error(`${text} is not a length`)
  return toPixels(length, percentBase)
}

const millimetres = (text: string): number => {
  const length = parseLength(text)
  if (!length) throw new Error(`${text} is not a length`)
  return toMillimetres(length)
}

describe('parseLength', () => {
  test.each([
    ['10', 10, 'px'],
    [' 10px ', 10, 'px'],
    ['2.5mm', 2.5, 'mm'],
    ['1e1cm', 10, 'cm'],
    ['-3pt', -3, 'pt'],
    ['.5in', 0.5, 'in'],
    ['4Q', 4, 'q'],
    ['50%', 50, '%'],
    ['7PX', 7, 'px'],
    ['5.', 5, 'px'],
  ])('reads %j', (text, value, unit) => {
    expect(parseLength(text)).toEqual({ value, unit })
  })

  test('takes the e of em for a unit and not for an exponent', () => {
    expect(parseLength('2em')).toEqual({ value: 2, unit: 'em' })
    expect(parseLength('2e1em')).toEqual({ value: 20, unit: 'em' })
  })

  test.each(['', 'auto', 'abc', '10 px', '10,5', '10xyz', '1e999', 'NaN', 'calc(1px + 2px)', '10vw', '10toString'])(
    'refuses %j',
    (text) => {
      expect(parseLength(text)).toBeNull()
    },
  )
})

describe('a very long number', () => {
  test('is judged at once', () => {
    expect(parseLength(`${'1'.repeat(200_000)}!`)).toBeNull()
  })
})

describe('toPixels', () => {
  test.each([
    ['1', 1],
    ['1px', 1],
    ['1in', 96],
    ['2.54cm', 96],
    ['25.4mm', 96],
    ['101.6Q', 96],
    ['72pt', 96],
    ['6pc', 96],
    ['1em', 16],
    ['1rem', 16],
    ['1ex', 8],
  ])('turns %s into %d pixels', (text, expected) => {
    expect(pixels(text)).toBeCloseTo(expected, 9)
  })

  test('leaves plain numbers and pixels exactly as written', () => {
    expect(pixels('0.1')).toBe(0.1)
    expect(pixels('595.28px')).toBe(595.28)
  })

  test('takes a percentage of the side it is given', () => {
    expect(pixels('25%', 200)).toBe(50)
  })
})

describe('toMillimetres', () => {
  test('keeps millimetres and centimetres exactly', () => {
    expect(millimetres('100mm')).toBe(100)
    expect(millimetres('21cm')).toBe(210)
  })

  test('counts 96 pixels to the inch when there is no unit', () => {
    expect(millimetres('96')).toBeCloseTo(25.4, 12)
    expect(millimetres('72pt')).toBeCloseTo(25.4, 12)
  })
})
