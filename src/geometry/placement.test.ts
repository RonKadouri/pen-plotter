import { describe, expect, test } from 'vitest'
import type { Bounds, Placement, Point } from '../core/types'
import { createPlacement, fitScale, placedBounds } from './placement'

/** A 40 x 20 mm drawing whose top-left corner is at (10, 5), y pointing down. */
const BOX: Bounds = { minX: 10, minY: 5, maxX: 50, maxY: 25 }
const TOP_LEFT: Point = { x: 10, y: 5 }
const TOP_RIGHT: Point = { x: 50, y: 5 }
const BOTTOM_LEFT: Point = { x: 10, y: 25 }

const place = (changes: Partial<Placement> = {}): Placement => ({
  scale: 1,
  rotationDeg: 0,
  centerX: 60,
  centerY: 70,
  ...changes,
})

const expectPoint = (actual: Point, x: number, y: number): void => {
  expect(actual.x).toBeCloseTo(x, 9)
  expect(actual.y).toBeCloseTo(y, 9)
}

describe('createPlacement', () => {
  test('puts the middle of the drawing on the requested centre', () => {
    expectPoint(createPlacement(BOX, place()).toPaper({ x: 30, y: 15 }), 60, 70)
  })

  test('flips y, so the top of the drawing is the far side of the paper', () => {
    const { toPaper } = createPlacement(BOX, place())
    expectPoint(toPaper(TOP_LEFT), 40, 80)
    expectPoint(toPaper(BOTTOM_LEFT), 40, 60)
  })

  test('does not mirror: left stays left', () => {
    const { toPaper } = createPlacement(BOX, place())
    expect(toPaper(TOP_LEFT).x).toBeLessThan(toPaper(TOP_RIGHT).x)
  })

  test('scales around the centre', () => {
    expectPoint(createPlacement(BOX, place({ scale: 2 })).toPaper(TOP_LEFT), 20, 90)
  })

  test('turns clockwise: after 90 degrees the top edge is on the right', () => {
    const { toPaper } = createPlacement(BOX, place({ rotationDeg: 90 }))
    expectPoint(toPaper(TOP_LEFT), 70, 90)
    expectPoint(toPaper(TOP_RIGHT), 70, 50)
  })

  test('toDrawing undoes toPaper', () => {
    const { toPaper, toDrawing } = createPlacement(BOX, place({ scale: 1.7, rotationDeg: 33 }))
    const point = { x: 17.3, y: 21.9 }
    const back = toDrawing(toPaper(point))
    expectPoint(back, point.x, point.y)
  })
})

describe('placedBounds', () => {
  test('is the box around the drawing on paper', () => {
    expect(placedBounds(BOX, place())).toEqual({ minX: 40, minY: 60, maxX: 80, maxY: 80 })
  })

  test('swaps width and height after a quarter turn', () => {
    const bounds = placedBounds(BOX, place({ rotationDeg: 90 }))
    expect(bounds.maxX - bounds.minX).toBeCloseTo(20, 9)
    expect(bounds.maxY - bounds.minY).toBeCloseTo(40, 9)
  })
})

describe('fitScale', () => {
  const area: Bounds = { minX: 0, minY: 0, maxX: 100, maxY: 100 }

  test('uses the tighter of width and height', () => {
    expect(fitScale(BOX, area, 0)).toBeCloseTo(2.5, 9)
  })

  test('accounts for rotation', () => {
    const tall: Bounds = { minX: 0, minY: 0, maxX: 20, maxY: 100 }
    expect(fitScale(BOX, tall, 0)).toBeCloseTo(0.5, 9)
    expect(fitScale(BOX, tall, 90)).toBeCloseTo(1, 9)
  })

  test('handles a drawing with no width, such as a single vertical line', () => {
    const line: Bounds = { minX: 5, minY: 0, maxX: 5, maxY: 50 }
    expect(fitScale(line, area, 0)).toBeCloseTo(2, 9)
  })

  test('leaves a single dot at its own size', () => {
    const dot: Bounds = { minX: 5, minY: 5, maxX: 5, maxY: 5 }
    expect(fitScale(dot, area, 0)).toBe(1)
  })
})
