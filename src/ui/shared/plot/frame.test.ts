import { describe, expect, test } from 'vitest'
import type { Paper, Placement } from '../../../core/types'
import { frameAround, offsetMatrix, toScreen } from './frame'

const BED = { x: 180, y: 180 }
const A6: Paper = { width: 105, height: 148, originX: 38, originY: 8 }

describe('frameAround', () => {
  test('shows the whole bed with the same room on every side', () => {
    const { minX, minY, width, height } = frameAround(BED, A6)

    expect(minX).toBe(minY)
    expect(minX).toBeLessThan(0)
    expect(width).toBe(180 - 2 * minX)
    expect(height).toBe(width)
  })

  test('grows for a sheet that hangs over the back', () => {
    const { minY, height } = frameAround(BED, { width: 148, height: 210, originX: 16, originY: 0 })

    expect(minY + height).toBeGreaterThan(210)
  })

  test('grows for a sheet that hangs over the left', () => {
    expect(frameAround(BED, { width: 210, height: 148, originX: -15, originY: 0 }).minX).toBeLessThan(-15)
  })
})

describe('toScreen', () => {
  const frame = { minX: -5, minY: -5, width: 190, height: 190 }

  test('puts the front of the bed at the bottom', () => {
    expect(toScreen(frame, 2, { x: 0, y: 0 })).toEqual({ x: 10, y: 370 })
    expect(toScreen(frame, 2, { x: 180, y: 180 })).toEqual({ x: 370, y: 10 })
  })
})

describe('offsetMatrix', () => {
  const frame = { minX: 0, minY: 0, width: 200, height: 200 }
  const at = (change: Partial<Placement>): Placement => ({ scale: 1, rotationDeg: 0, centerX: 50, centerY: 50, ...change })
  const apply = (matrix: string, x: number, y: number): readonly [number, number] => {
    const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0] = matrix.replace(/matrix\(|\)/g, '').split(',').map(Number)
    return [a * x + c * y + e, b * x + d * y + f]
  }
  /** The drawing's middle on the screen: 38 + 50 from the left, 200 - 8 - 50 from the top. */
  const MIDDLE = [88, 142] as const

  test('is nothing while the picture on screen is up to date', () => {
    expect(offsetMatrix(frame, 1, { paper: A6, placement: at({}) }, { paper: A6, placement: at({}) })).toBeNull()
  })

  test('follows a drag at once', () => {
    const matrix = offsetMatrix(frame, 1, { paper: A6, placement: at({}) }, { paper: A6, placement: at({ centerX: 60, centerY: 45 }) })

    expect(apply(matrix ?? '', 0, 0)).toEqual([10, 5])
  })

  test('grows and turns about the middle of the drawing', () => {
    const matrix = offsetMatrix(frame, 1, { paper: A6, placement: at({}) }, { paper: A6, placement: at({ scale: 2, rotationDeg: 90 }) }) ?? ''

    const [x, y] = apply(matrix, ...MIDDLE)
    const [rightX, rightY] = apply(matrix, MIDDLE[0] + 10, MIDDLE[1])
    expect([x, y]).toEqual(MIDDLE)
    // Clockwise: what was to the right of the middle is now below it.
    expect(rightX).toBeCloseTo(MIDDLE[0])
    expect(rightY).toBeCloseTo(MIDDLE[1] + 20)
  })

  test('moves with the sheet', () => {
    const matrix = offsetMatrix(frame, 2, { paper: A6, placement: at({}) }, { paper: { ...A6, originX: 0 }, placement: at({}) })

    expect(apply(matrix ?? '', 0, 0)).toEqual([-76, 0])
  })
})
