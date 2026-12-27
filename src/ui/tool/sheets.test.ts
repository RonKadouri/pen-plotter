import { describe, expect, test } from 'vitest'
import { PRINTER_IDS } from '../../core/printers'
import { DEFAULT_PROFILE, defaultProfile } from '../../core/profile'
import { drawingArea } from '../../geometry'
import { hangsOverBed, laidOut, reachesClips, sheetFor, sheetSize } from './sheets'

describe('sheetFor', () => {
  test('knows a sheet by its size', () => {
    expect(sheetFor({ width: 105, height: 148 }, 'a1-mini')).toBe('a6')
    expect(sheetFor({ width: 148, height: 105 }, 'a1-mini')).toBe('a6Wide')
    expect(sheetFor({ width: 148, height: 210 }, 'a1-mini')).toBe('a5')
  })

  test('calls any other size custom', () => {
    expect(sheetFor({ width: 100, height: 100 }, 'a1-mini')).toBe('custom')
  })
})

describe('the largest sheet', () => {
  test.each(PRINTER_IDS)('is as deep as the pen reaches on the %s, in whole millimetres, and as wide as the bed, so that the clips reach it', (printer) => {
    const profile = defaultProfile(printer)
    const { bed } = profile
    const area = drawingArea(profile, { width: bed.x, height: bed.y, originX: 0, originY: 0 })
    if (!area) throw new Error('The pen reaches nothing')
    expect(sheetSize('full', printer)).toEqual({ width: bed.x, height: Math.floor(area.maxY - area.minY) })
  })

  test('belongs to one printer only', () => {
    expect(sheetFor({ width: 180, height: 164 }, 'a1-mini')).toBe('full')
    expect(sheetFor({ width: 180, height: 164 }, 'a1')).toBe('custom')
    expect(sheetFor({ width: 256, height: 240 }, 'a1')).toBe('full')
  })
})

describe('laidOut', () => {
  test('puts an A6 sheet in the middle of what the pen can reach, on whole millimetres', () => {
    expect(laidOut(sheetSize('a6', 'a1-mini'), DEFAULT_PROFILE)).toEqual({ width: 105, height: 148, originX: 38, originY: 8 })
  })

  test('leaves the pen all of the full sheet but the 10 mm under the clips on each side', () => {
    const area = drawingArea(DEFAULT_PROFILE, laidOut(sheetSize('full', 'a1-mini'), DEFAULT_PROFILE))
    expect(area).toEqual({ minX: 10, minY: 0, maxX: 170, maxY: 164 })
  })

  test.each<[string, number, number, boolean]>([
    ['the full sheet', 0, 180, true],
    ['one just under both clips', 9.9, 160.2, true],
    ['one that ends where the clips do', 10, 160, false],
    ['one under the left clip only', 0, 148, false],
    ['one under the right clip only', 32, 148, false],
    ['A6 in the middle', 38, 105, false],
  ])('%s: held at the edges of the bed or not', (_name, originX, width, isHeld) => {
    expect(reachesClips({ width, height: 148, originX, originY: 0 }, DEFAULT_PROFILE.bed)).toBe(isHeld)
  })

  test.each(['a6', 'a6Wide'] as const)('leaves the pen able to reach all of the %s sheet', (id) => {
    const paper = laidOut(sheetSize(id, 'a1-mini'), DEFAULT_PROFILE)

    const area = drawingArea(DEFAULT_PROFILE, paper)

    expect(area).toEqual({ minX: 0, minY: 0, maxX: paper.width, maxY: paper.height })
  })

  test('lines a sheet that is too deep up with the front edge', () => {
    expect(laidOut(sheetSize('a5', 'a1-mini'), DEFAULT_PROFILE)).toMatchObject({ originX: 16, originY: 0 })
  })

  test('lets a sheet that is too wide hang over both sides alike', () => {
    expect(laidOut(sheetSize('a5Wide', 'a1-mini'), DEFAULT_PROFILE)).toMatchObject({ originX: -15, originY: 8 })
  })
})

describe('hangsOverBed', () => {
  test('flags an A5 sheet, as the spec asks', () => {
    expect(hangsOverBed(laidOut(sheetSize('a5', 'a1-mini'), DEFAULT_PROFILE), DEFAULT_PROFILE.bed)).toBe(true)
  })

  test('flags a small sheet that was moved over the edge', () => {
    expect(hangsOverBed({ width: 105, height: 148, originX: 80, originY: 0 }, DEFAULT_PROFILE.bed)).toBe(true)
    expect(hangsOverBed({ width: 105, height: 148, originX: -1, originY: 0 }, DEFAULT_PROFILE.bed)).toBe(true)
  })

  test('accepts an A5 sheet on the A1, either way round', () => {
    const profile = defaultProfile('a1')
    for (const id of ['a5', 'a5Wide'] as const) expect(hangsOverBed(laidOut(sheetSize(id, 'a1'), profile), profile.bed)).toBe(false)
  })

  test('accepts a sheet that lies on the bed', () => {
    expect(hangsOverBed(laidOut(sheetSize('a6', 'a1-mini'), DEFAULT_PROFILE), DEFAULT_PROFILE.bed)).toBe(false)
  })
})
