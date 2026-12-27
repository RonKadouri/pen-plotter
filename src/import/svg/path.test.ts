import { describe, expect, test } from 'vitest'
import { parsePath } from './path'
import { describePath } from './testkit'

const read = (data: string): readonly string[] => parsePath(data).subPaths.map(describePath)

describe('lines', () => {
  test.each([
    ['M10 20L30 40', '10,20 30,40'],
    ['M10 20l30 40', '10,20 40,60'],
    ['M10 20 30 40 50 60', '10,20 30,40 50,60'],
    ['m10 20 30 40 50 60', '10,20 40,60 90,120'],
    ['M10 20H50V60', '10,20 50,20 50,60'],
    ['M10 20h50v60', '10,20 60,20 60,80'],
    ['M10 20H50 60 70', '10,20 50,20 60,20 70,20'],
    ['M0 0h10v10h-10z', '0,0 10,0 10,10 0,10 Z'],
  ])('%s', (data, expected) => {
    expect(read(data)).toEqual([expected])
  })
})

describe('subpaths', () => {
  test('each move starts a new one', () => {
    expect(read('M0 0L1 1M5 5L6 6')).toEqual(['0,0 1,1', '5,5 6,6'])
  })

  test('a relative move counts from the end of the last subpath, or from its start when it was closed', () => {
    expect(read('M10 10h5m5 5h5')).toEqual(['10,10 15,10', '20,15 25,15'])
    expect(read('M10 10h5v5zm5 5h5')).toEqual(['10,10 15,10 15,15 Z', '15,15 20,15'])
  })

  test('drawing may go on after closing without a move', () => {
    expect(read('M10 10h5v5zl0 9')).toEqual(['10,10 15,10 15,15 Z', '10,10 10,19'])
  })

  test('keeps dots and drops empty moves', () => {
    expect(read('M5 5h0M6 6zM7 7M8 8L9 9')).toEqual(['5,5', '6,6', '8,8 9,9'])
  })
})

describe('curves', () => {
  test('cubic, absolute and relative', () => {
    expect(read('M10 10C20 0 30 0 40 10')).toEqual(['10,10 C20,0 30,0 40,10'])
    expect(read('M10 10c10 -10 20 -10 30 0')).toEqual(['10,10 C20,0 30,0 40,10'])
  })

  test('smooth cubic mirrors the last control point, but only after another cubic', () => {
    expect(read('M10 10C20 0 30 0 40 10S60 20 70 10')).toEqual(['10,10 C20,0 30,0 40,10 C50,20 60,20 70,10'])
    expect(read('M10 10c10-10 20-10 30 0s20 10 30 0')).toEqual(['10,10 C20,0 30,0 40,10 C50,20 60,20 70,10'])
    expect(read('M10 10S20 20 30 10')).toEqual(['10,10 C10,10 20,20 30,10'])
    expect(read('M0 0Q5 5 10 10S20 20 30 10')[0]).toContain('C10,10 20,20 30,10')
  })

  test('quadratic becomes the same curve as a cubic', () => {
    expect(read('M0 0Q30 60 90 0')).toEqual(['0,0 C20,40 50,40 90,0'])
    expect(read('M10 0q30 60 90 0')).toEqual(['10,0 C30,40 60,40 100,0'])
  })

  test('smooth quadratic mirrors the last control point, again and again', () => {
    expect(read('M0 0Q30 60 60 0T120 0 180 0')).toEqual(read('M0 0Q30 60 60 0Q90 -60 120 0Q150 60 180 0'))
    expect(read('M0 0q30 60 60 0t60 0 60 0')).toEqual(read('M0 0Q30 60 60 0Q90 -60 120 0Q150 60 180 0'))
  })

  test('smooth quadratic after anything else is a straight line', () => {
    expect(read('M0 0L10 0T40 0')).toEqual(['0,0 10,0 C10,0 20,0 40,0'])
  })
})

describe('arcs', () => {
  test('may run their flags together, as optimisers write them', () => {
    const spelledOut = read('M0 0a1 1 0 0 0 .5 .5')
    expect(read('M0 0a1 1 0 00.5.5')).toEqual(spelledOut)
    expect(read('M0 0a1,1,0,0,0,.5,.5')).toEqual(spelledOut)
    expect(read('M0 0a1 1 0 00.5.5 1 1 0 01.5.5')).toEqual(read('M0 0a1 1 0 0 0 .5 .5a1 1 0 0 1 .5 .5'))
  })

  test('end exactly where the data says', () => {
    const [{ segments }] = parsePath('M1 2A3 4 50 1 0 0.1 0.7').subPaths
    expect(segments.at(-1)?.to).toEqual({ x: 0.1, y: 0.7 })
  })

  test('two halves make a circle', () => {
    const [{ segments, closed }] = parsePath('M0 5a5 5 0 1,0 10,0a5 5 0 1,0 -10,0Z').subPaths
    expect(segments).toHaveLength(8)
    expect(closed).toBe(true)
  })

  test('a smooth curve after an arc does not mirror anything', () => {
    expect(read('M0 0A5 5 0 0 1 10 0S20 20 30 10')[0]).toContain('C10,0 20,20 30,10')
  })
})

describe('odd but valid data', () => {
  test.each([
    ['M10-20.5.5.5L-1-1', '10,-20.5 0.5,0.5 -1,-1'],
    ['M1e1 2E+1L.5e2-1e-1', '10,20 50,-0.1'],
    ['M010 05L020 00', '10,5 20,0'],
    ['M10,10,L20,20,', '10,10 20,20'],
    ['  M 10 , 10\n\tL 20 , 20  ', '10,10 20,20'],
    ['M10. 10.L20. 20.', '10,10 20,20'],
  ])('reads %j', (data, expected) => {
    expect(parsePath(data).isComplete).toBe(true)
    expect(read(data)).toEqual([expected])
  })

  test.each(['', '   ', 'M5 5'])('%j draws nothing and is no mistake', (data) => {
    expect(parsePath(data)).toEqual({ subPaths: [], isComplete: true })
  })
})

describe('broken data', () => {
  test.each([
    ['M0 0L10 10L20', '0,0 10,10'],
    ['M0 0L10 10 20', '0,0 10,10'],
    ['M0 0L10 10X20 20', '0,0 10,10'],
    ['M0 0L10 10#L20 20', '0,0 10,10'],
    ['M0 0L10 10L20,,20', '0,0 10,10'],
    ['M0 0L10 10L,20 20', '0,0 10,10'],
    ['M0 0L10 10A5 5 0 2 0 20 20', '0,0 10,10'],
    ['M0 0L10 10R20 20 30 30', '0,0 10,10'],
    ['M0 0L10 10L1e999 5', '0,0 10,10'],
    ['M0 0L10 10LNaN 5', '0,0 10,10'],
    ['M0 0L10 10z5', '0,0 10,10 Z'],
    ['M0 0L10 10L20 20.5e', '0,0 10,10'],
    ['M0 0L10 10L20 2e+L30 30', '0,0 10,10'],
    ['M0 0L10 10,,L5 5', '0,0 10,10'],
  ])('%s is drawn up to the mistake', (data, expected) => {
    expect(parsePath(data).isComplete).toBe(false)
    expect(read(data)).toEqual([expected])
  })

  test.each(['L10 10', '10 10', 'M', 'M10', ',M0 0L5 5', 'none'])('%j draws nothing', (data) => {
    expect(parsePath(data)).toEqual({ subPaths: [], isComplete: false })
  })
})
