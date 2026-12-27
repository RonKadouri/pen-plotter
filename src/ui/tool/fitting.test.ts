import { describe, expect, test } from 'vitest'
import type { Bounds, Placement } from '../../core/types'
import type { InkBox } from '../../geometry/hull'
import { placedBounds } from '../../geometry/placement'
import { asDrawn, centred, fitted, resized, startingPlace, turned } from './fitting'

const A6: Bounds = { minX: 0, minY: 0, maxX: 105, maxY: 148 }
const box = (width: number, height: number): Bounds => ({ minX: 10, minY: 20, maxX: 10 + width, maxY: 20 + height })

/** A circle, as fine as makes no difference. */
const disc = (diameter: number): InkBox => {
  const radius = diameter / 2
  const hull = Array.from({ length: 360 }, (_, i) => ({ x: radius + radius * Math.cos((i * Math.PI) / 180), y: radius + radius * Math.sin((i * Math.PI) / 180) }))
  return { minX: 0, minY: 0, maxX: diameter, maxY: diameter, hull }
}
/** Half of a square of 40 mm, so its middle is not the middle of its box when it is turned. */
const TRIANGLE: InkBox = { minX: 0, minY: 0, maxX: 40, maxY: 40, hull: [{ x: 0, y: 0 }, { x: 40, y: 40 }, { x: 0, y: 40 }] }

const middle = ({ minX, minY, maxX, maxY }: Bounds): readonly number[] => [(minX + maxX) / 2, (minY + maxY) / 2]
const close = (values: readonly number[]): readonly unknown[] => values.map((value) => expect.closeTo(value, 6))

describe('a drawing that is turned by 45 degrees', () => {
  const at45: Placement = { scale: 1, rotationDeg: 45, centerX: 30, centerY: 40 }

  test('is as large as its ink, and fits the sheet by that', () => {
    const { minX, maxX } = placedBounds(disc(40), at45)
    expect(maxX - minX).toBeCloseTo(40, 2)

    const large = placedBounds(disc(40), fitted(disc(40), A6, 45))
    expect(large.maxX - large.minX).toBeCloseTo(95, 2)
    expect(resized(at45, disc(40), { width: 80 }).scale).toBeCloseTo(2, 3)
  })

  test('has the middle of its ink in the middle of the sheet, also when its box is not there', () => {
    expect(middle(placedBounds(TRIANGLE, centred(at45, A6, TRIANGLE)))).toEqual(close([52.5, 74]))
    expect(middle(placedBounds(TRIANGLE, fitted(TRIANGLE, A6, 45)))).toEqual(close([52.5, 74]))
  })

  test('stays where it is when it gets another size', () => {
    const before = placedBounds(TRIANGLE, at45)
    const after = placedBounds(TRIANGLE, resized(at45, TRIANGLE, { height: 20 }))
    expect(middle(after)).toEqual(close(middle(before)))
    expect(after.maxY - after.minY).toBeCloseTo(20)
  })
})

describe('startingPlace', () => {
  test('keeps the size in the file when it fits, in the middle of the area', () => {
    expect(startingPlace(box(50, 60), A6)).toEqual({ placement: { scale: 1, rotationDeg: 0, centerX: 52.5, centerY: 74 }, isShrunk: false })
  })

  test('keeps a drawing that fills the sheet exactly', () => {
    expect(startingPlace(box(105, 148), A6).isShrunk).toBe(false)
  })

  test('shrinks a drawing that is too large, with room left around it', () => {
    const bounds = box(400, 200)

    const { placement, isShrunk } = startingPlace(bounds, A6)

    const placed = placedBounds(bounds, placement)
    expect(isShrunk).toBe(true)
    expect(placed.minX).toBeCloseTo(5)
    expect(placed.maxX).toBeCloseTo(100)
  })

  test('copes with a single straight line, which has no height', () => {
    expect(startingPlace(box(40, 0), A6).placement.scale).toBe(1)
    expect(startingPlace(box(400, 0), A6).placement.scale).toBeCloseTo(95 / 400)
  })
})

describe('fitted', () => {
  test('enlarges a small drawing as well', () => {
    const bounds = box(10, 10)

    const placed = placedBounds(bounds, fitted(bounds, A6, 0))

    expect(placed.maxX - placed.minX).toBeCloseTo(95)
  })

  test('fits the drawing as it is turned', () => {
    const bounds = box(100, 50)

    const placed = placedBounds(bounds, fitted(bounds, A6, 90))

    expect(placed.maxX - placed.minX).toBeCloseTo(69)
    expect(placed.maxY - placed.minY).toBeCloseTo(138)
  })
})

describe('centred', () => {
  test('moves the drawing without changing its size or turn', () => {
    expect(centred({ scale: 2, rotationDeg: 30, centerX: 1, centerY: 2 }, A6, box(30, 10))).toEqual({ scale: 2, rotationDeg: 30, centerX: 52.5, centerY: 74 })
  })
})

describe('resized', () => {
  const start = { scale: 1, rotationDeg: 0, centerX: 50, centerY: 50 }

  test('sets the width and keeps the proportions', () => {
    const placed = placedBounds(box(50, 100), resized(start, box(50, 100), { width: 25 }))

    expect(placed.maxX - placed.minX).toBeCloseTo(25)
    expect(placed.maxY - placed.minY).toBeCloseTo(50)
  })

  test('means the height on the paper, also when the drawing is turned', () => {
    const placed = placedBounds(box(50, 100), resized({ ...start, rotationDeg: 90 }, box(50, 100), { height: 25 }))

    expect(placed.maxY - placed.minY).toBeCloseTo(25)
  })

  test('leaves the size alone when that side has no length', () => {
    expect(resized(start, box(50, 0), { height: 25 })).toBe(start)
  })
})

describe('asDrawn', () => {
  test('puts a template on its own sheet exactly where it was drawn', () => {
    const placement = asDrawn({ minX: 10, minY: 9, maxX: 95, maxY: 140 }, { width: 105, height: 148 })

    expect(placedBounds({ minX: 10, minY: 9, maxX: 95, maxY: 140 }, placement)).toEqual({ minX: 10, minY: 8, maxX: 95, maxY: 139 })
  })
})

describe('turned', () => {
  test.each([
    [0, 90, 90],
    [90, 90, 180],
    [180, 90, -90],
    [-90, 90, 0],
    [170, 15, -175],
  ])('from %d by %d gives %d', (from, by, to) => {
    expect(turned({ scale: 1, rotationDeg: from, centerX: 0, centerY: 0 }, by).rotationDeg).toBe(to)
  })
})
