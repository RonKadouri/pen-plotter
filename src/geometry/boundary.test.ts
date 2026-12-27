import { describe, expect, test } from 'vitest'
import type { Point } from '../core/types'
import { createBoundary } from './boundary'
import type { Edge } from './boundary'
import { createDice, distanceToInk } from './testkit'

const point = (x: number, y: number): Point => ({ x, y })
const WALL: Edge = { a: point(5, 0), b: point(5, 10) }

describe('createBoundary', () => {
  const boundary = createBoundary([WALL, { a: point(20, 3), b: point(60, 4) }])

  test('is crossed by a way through it, from either side', () => {
    expect(boundary.isCrossed(point(0, 5), point(10, 5))).toBe(true)
    expect(boundary.isCrossed(point(10, 5), point(0, 5))).toBe(true)
    expect(boundary.isCrossed(point(30, 0), point(31, 9))).toBe(true)
  })

  test('is not crossed beside it, above it or short of it', () => {
    expect(boundary.isCrossed(point(4.999, 0), point(4.999, 10))).toBe(false)
    expect(boundary.isCrossed(point(0, 11), point(10, 11))).toBe(false)
    expect(boundary.isCrossed(point(0, 5), point(4.999, 5))).toBe(false)
  })

  test('counts a touch as a crossing', () => {
    expect(boundary.isCrossed(point(0, 5), point(5, 5))).toBe(true)
    expect(boundary.isCrossed(point(0, 10), point(10, 10))).toBe(true)
  })

  test('is near a point within reach of it, measured to its ends as well', () => {
    expect(boundary.isNear(point(4.8, 5), 0.2 + 1e-9)).toBe(true)
    expect(boundary.isNear(point(4.7, 5), 0.2)).toBe(false)
    expect(boundary.isNear(point(5.3, 10.4), 0.5 + 1e-9)).toBe(true)
    expect(boundary.isNear(point(5.3, 10.5), 0.5)).toBe(false)
    expect(boundary.isNear(point(40, 3.6), 0.2)).toBe(true)
  })

  test('without edges is never crossed and never near', () => {
    const nothing = createBoundary([])
    expect(nothing.isCrossed(point(0, 0), point(9, 9))).toBe(false)
    expect(nothing.isNear(point(0, 0), 100)).toBe(false)
  })

  test('misses no edge, however long or short the others are', () => {
    const dice = createDice(51)
    for (let round = 0; round < 40; round++) {
      const edges = Array.from({ length: 60 }, (): Edge => {
        const a = dice.point(0, 50)
        const reach = dice.pick([0.5, 5, 40])
        return { a, b: point(a.x + dice.number(-reach, reach), a.y + dice.number(-reach, reach)) }
      })
      const { isCrossed, isNear } = createBoundary(edges)
      for (let i = 0; i < 40; i++) {
        const [p, q] = [dice.point(0, 50), dice.point(0, 50)]
        expect(isCrossed(p, q)).toBe(edges.some(({ a, b }) => meets(p, q, a, b)))
        const nearest = Math.min(...edges.map(({ a, b }) => distanceToInk(p, { points: [a, b], closed: false, pen: 0 })))
        const reach = dice.number(0, 2)
        expect(isNear(p, reach)).toBe(nearest <= reach)
      }
    }
  })
})

/** Solves for the meeting point, unlike the code under test, which only looks at sides. */
function meets(p: Point, q: Point, a: Point, b: Point): boolean {
  const [ux, uy, vx, vy] = [q.x - p.x, q.y - p.y, b.x - a.x, b.y - a.y]
  const across = ux * vy - uy * vx
  const t = ((a.x - p.x) * vy - (a.y - p.y) * vx) / across
  const s = ((a.x - p.x) * uy - (a.y - p.y) * ux) / across
  return t >= 0 && t <= 1 && s >= 0 && s <= 1
}
