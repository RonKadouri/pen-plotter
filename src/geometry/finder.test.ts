import { describe, expect, test } from 'vitest'
import { createFinder } from './finder'
import { createDice } from './testkit'

describe('createFinder', () => {
  test('finds the items within a stretch, both ends included, in order', () => {
    const find = createFinder([5, 1, 3, 3, 9], (value) => value)
    expect(find(3, 5)).toEqual([3, 3, 5])
    expect(find(0, 100)).toEqual([1, 3, 3, 5, 9])
    expect(find(4, 4.5)).toEqual([])
    expect(find(10, 20)).toEqual([])
    expect(find(5, 3)).toEqual([])
  })

  test('finds nothing among no items', () => {
    expect(createFinder([], (value: number) => value)(0, 10)).toEqual([])
  })

  test('agrees with looking at every item', () => {
    const dice = createDice(50)
    const items = Array.from({ length: 300 }, () => ({ place: dice.pick([dice.number(0, 50), dice.integer(0, 50)]) }))
    const find = createFinder(items, ({ place }) => place)
    for (let round = 0; round < 500; round++) {
      const [from, to] = [dice.integer(-5, 55), dice.number(-5, 55)]
      const expected = items.filter(({ place }) => place >= from && place <= to)
      expect(new Set(find(from, to))).toEqual(new Set(expected))
    }
  })
})
