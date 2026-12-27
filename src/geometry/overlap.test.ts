import { expect, test } from 'vitest'
import type { Bounds } from '../core/types'
import { createOverlapFinder, isOverlapping } from './overlap'
import { createDice } from './testkit'

test('finds the same boxes as looking at all of them, in their order', () => {
  const dice = createDice(5)
  const box = (size: number): Bounds => {
    const { x, y } = dice.point(0, 100)
    return { minX: x, minY: y, maxX: x + dice.number(0, size), maxY: y + dice.number(0, size) }
  }
  for (const size of [1, 10, 90]) {
    const boxes = Array.from({ length: 300 }, (_, i) => (i % 7 === 0 ? null : box(size)))
    const find = createOverlapFinder(boxes)
    for (let round = 0; round < 60; round++) {
      const asked = box(dice.pick([1, 200]))
      expect(find(asked)).toEqual(boxes.flatMap((other, i) => (other && isOverlapping(asked, other) ? [i] : [])))
    }
  }
})

test('finds nothing where there is nothing', () => {
  expect(createOverlapFinder([])({ minX: 0, minY: 0, maxX: 9, maxY: 9 })).toEqual([])
  expect(createOverlapFinder([null])({ minX: 0, minY: 0, maxX: 9, maxY: 9 })).toEqual([])
})
