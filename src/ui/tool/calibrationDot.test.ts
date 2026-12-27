import { describe, expect, test } from 'vitest'
import { DEFAULT_PROFILE } from '../../core/profile'
import { dotOnSheet } from './calibrationDot'
import { laidOut, sheetSize } from './sheets'

describe('dotOnSheet', () => {
  test('is the middle of a sheet the pen can reach all of', () => {
    const dot = dotOnSheet(laidOut(sheetSize('a6', 'a1-mini'), DEFAULT_PROFILE), DEFAULT_PROFILE)

    expect(dot?.x).toBeCloseTo(52.5, 1)
    expect(dot?.y).toBeCloseTo(74, 1)
  })

  test('does not depend on where the sheet lies, as long as the pen reaches it', () => {
    const paper = laidOut(sheetSize('a6', 'a1-mini'), DEFAULT_PROFILE)

    const here = dotOnSheet(paper, DEFAULT_PROFILE)
    const there = dotOnSheet({ ...paper, originX: 13, originY: 1 }, DEFAULT_PROFILE)

    expect(there?.x).toBeCloseTo(here?.x ?? NaN, 1)
    expect(there?.y).toBeCloseTo(here?.y ?? NaN, 1)
  })

  test('is nowhere when the pen cannot reach the sheet', () => {
    expect(dotOnSheet({ width: 50, height: 50, originX: 500, originY: 0 }, DEFAULT_PROFILE)).toBeNull()
  })
})
