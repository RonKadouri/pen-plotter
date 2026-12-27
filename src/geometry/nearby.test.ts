import { describe, expect, test } from 'vitest'
import { createNearIndex } from './nearby'
import { createDice } from './testkit'

const isWithin = (a: readonly number[], b: readonly number[], radius: number): boolean =>
  a.every((value, i) => Math.abs(value - b[i]) <= radius)

describe('createNearIndex', () => {
  test.each([
    { values: 2, radius: 0.1 },
    { values: 4, radius: 0.05 },
    { values: 2, radius: 3 },
  ])('finds everything within $radius of $values numbers, on either side of any rounding border', ({ values, radius }) => {
    const dice = createDice(10)
    const spread = 15 * radius
    const positions = Array.from({ length: 400 }, () =>
      Array.from({ length: values }, () => dice.number(-spread, spread)),
    )
    const index = createNearIndex(radius)
    positions.forEach((position, id) => index.add(position, id))

    for (const position of positions) {
      const found = new Set(index.near(position))
      const expected = positions.flatMap((other, id) => (isWithin(position, other, radius) ? [id] : []))
      expect(expected.filter((id) => !found.has(id))).toEqual([])
    }
  })

  test('finds a neighbour that is exactly the radius away', () => {
    const index = createNearIndex(0.1)
    for (let i = 0; i < 200; i++) index.add([i / 10, 0], i)
    for (let i = 1; i < 199; i++) expect(index.near([i / 10, 0])).toEqual(expect.arrayContaining([i - 1, i, i + 1]))
  })

  test('with a radius of zero finds the same position again', () => {
    const index = createNearIndex(0)
    index.add([1.23, 4.56], 7)
    expect(index.near([1.23, 4.56])).toEqual([7])
  })

  test('returns each id once, and not everything there is', () => {
    const index = createNearIndex(0.1)
    for (let i = 0; i < 1000; i++) index.add([i, -i], i)
    for (const position of [[500, -500], [0, 0], [500.05, -499.95]]) {
      const found = index.near(position)
      expect(new Set(found).size).toBe(found.length)
      expect(found.length).toBeLessThan(5)
    }
  })

  test('finds nothing where nothing was added', () => {
    expect(createNearIndex(0.1).near([1, 2])).toEqual([])
  })
})
