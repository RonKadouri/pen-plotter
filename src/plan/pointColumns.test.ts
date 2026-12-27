import { describe, expect, test } from 'vitest'
import type { Point } from '../core/types'
import { PointColumns } from './pointColumns'
import { seededRandom } from './sampleStrokes'
import type { Random } from './sampleStrokes'

const scatter = (count: number, random: Random, width = 180, height = 164): readonly Point[] =>
  Array.from({ length: count }, () => ({ x: random() * width, y: random() * height }))

const distancesFrom = (target: Point, points: readonly Point[]): readonly number[] =>
  points.map(({ x, y }) => Math.hypot(x - target.x, y - target.y))

/** Compares distances rather than indices, because two points may be equally far away. */
function expectNearest(points: readonly Point[], target: Point, count: number): void {
  const found = new PointColumns(points).nearest(target, count)
  const distances = distancesFrom(target, points)
  const expected = distances.toSorted((a, b) => a - b).slice(0, count)
  expect(new Set(found).size).toBe(found.length)
  expect(found.map((index) => distances[index])).toEqual(expected)
}

describe('PointColumns', () => {
  test.each([1, 2, 7, 22])('finds the same %i nearest points as looking at all of them', (count) => {
    const random = seededRandom(count)
    const points = scatter(400, random)
    for (const target of scatter(60, random)) expectNearest(points, target, count)
  })

  test('finds them from far outside the drawing', () => {
    const points = scatter(200, seededRandom(1))
    for (const target of [{ x: -500, y: 80 }, { x: 90, y: 900 }, { x: 1000, y: -1000 }]) {
      expectNearest(points, target, 5)
    }
  })

  test.each([
    ['in one row', 180, 0],
    ['in one column', 0, 164],
    ['in one spot', 0, 0],
  ])('copes with points all %s', (_name, width, height) => {
    const random = seededRandom(3)
    const points = scatter(100, random, width, height)
    for (const target of scatter(20, random)) expectNearest(points, target, 6)
  })

  test('copes with a crowd in one corner and a single point far away', () => {
    const random = seededRandom(4)
    const points = [...scatter(500, random, 0.5, 0.5), { x: 180, y: 164 }]
    for (const target of scatter(30, random)) expectNearest(points, target, 4)
  })

  test('stops at the given distance', () => {
    const random = seededRandom(8)
    const points = scatter(400, random)
    const columns = new PointColumns(points)
    for (const target of scatter(60, random)) {
      const limit = random() * 40
      const distances = distancesFrom(target, points)
      const expected = distances.filter((distance) => distance < limit).toSorted((a, b) => a - b).slice(0, 12)
      expect(columns.nearest(target, 12, limit).map((index) => distances[index])).toEqual(expected)
    }
  })

  test('passes over points it is told to leave out', () => {
    const random = seededRandom(9)
    const points = scatter(400, random)
    const columns = new PointColumns(points)
    const isEven = (index: number): boolean => index % 2 === 0
    for (const target of scatter(60, random)) {
      const distances = distancesFrom(target, points)
      const expected = distances.filter((_, index) => isEven(index)).toSorted((a, b) => a - b).slice(0, 5)
      expect(columns.nearest(target, 5, Infinity, isEven).map((index) => distances[index])).toEqual(expected)
    }
  })

  test('returns every point when asked for more than there are', () => {
    const points = scatter(5, seededRandom(5))
    expect(new PointColumns(points).nearest({ x: 0, y: 0 }, 9)).toHaveLength(5)
  })

  test('never returns a removed point, and empties completely', () => {
    const middle = { x: 90, y: 82 }
    const points = scatter(80, seededRandom(6))
    const columns = new PointColumns(points)
    const seen = points.map(() => {
      const [nearest] = columns.nearest(middle, 1)
      columns.remove(nearest)
      return nearest
    })
    const distances = distancesFrom(middle, points)
    expect(seen.map((index) => distances[index])).toEqual(distances.toSorted((a, b) => a - b))
    expect(columns.nearest(middle, 1)).toEqual([])
  })

  test('loses only the point that is removed, even when asked twice', () => {
    const points = scatter(30, seededRandom(7))
    const columns = new PointColumns(points)
    columns.remove(12)
    columns.remove(12)
    const others = points.map((_, index) => index).filter((index) => index !== 12)
    expect(columns.nearest({ x: 0, y: 0 }, 30).toSorted((a, b) => a - b)).toEqual(others)
  })
})
