import { describe, expect, test } from 'vitest'
import type { Bounds, FillRule, Point, Stroke } from '../core/types'
import { hatchShapes } from './hatch'
import { createRegion } from './region'
import { createDice, inkLength, loop, square, timed, windingNumber } from './testkit'
import type { Dice } from './testkit'

const LEFT_TO_RIGHT = { minX: -Infinity, maxX: Infinity }

function regionOf(outlines: readonly (readonly Point[])[], fill: FillRule = 'nonzero') {
  const region = createRegion(outlines, fill)
  if (region === null) throw new Error('the test area must have a size')
  return region
}

/** Outlines on a coarse grid share corners, edges and heights all the time. */
const gridOutline = (dice: Dice): Stroke =>
  loop(...Array.from({ length: dice.integer(3, 9) }, () => [dice.integer(0, 9), dice.integer(0, 9)] as const))

/** Small squares all over a page of 100 by 100 mm, with a frame around them in the same outline. */
function speckledPage(dice: Dice, count: number): readonly Stroke[] {
  const specks = Array.from({ length: count }, () => square(dice.number(2, 97), dice.number(2, 97), 0.5))
  return [square(0, 0, 100), square(1, 1, 98), ...specks]
}

describe('createRegion', () => {
  test('is the same area as counting the turns around each point, for both fill rules', () => {
    const dice = createDice(61)
    for (let round = 0; round < 300; round++) {
      const outlines = Array.from({ length: dice.integer(1, 4) }, () => gridOutline(dice))
      const fill = dice.pick(['nonzero', 'evenodd'] as const)
      const region = createRegion(outlines.map(({ points }) => points), fill)
      if (region === null) continue
      for (let i = 0; i < 20; i++) {
        const p = { x: dice.number(-1, 10), y: dice.pick([dice.number(-1, 10), dice.integer(0, 9) + 0.001]) }
        const turns = windingNumber(p, outlines)
        const isInside = fill === 'evenodd' ? turns % 2 !== 0 : turns !== 0
        expect(region.contains(p), `round ${round}`).toBe(isInside)
        expect(region.spansAt(p.y).some(({ from, to }) => from < p.x && p.x < to), `round ${round}`).toBe(isInside)
      }
    }
  })

  test('finds every edge whose box reaches into another one, and no other', () => {
    const dice = createDice(62)
    for (let round = 0; round < 200; round++) {
      const outlines = Array.from({ length: dice.integer(1, 30) }, () => gridOutline(dice).points)
      const edges = outlines.flatMap((points) => points.map((a, i) => ({ a, b: points[(i + 1) % points.length] })))
      const [x, y] = [dice.integer(-1, 9), dice.number(-1, 10)]
      const box: Bounds = dice.pick([{ minX: x, minY: y, maxX: x + 2, maxY: y + 1 }, { ...LEFT_TO_RIGHT, minY: y, maxY: y }])
      const expected = edges.filter(
        ({ a, b }) =>
          Math.min(a.x, b.x) <= box.maxX && Math.max(a.x, b.x) >= box.minX && Math.min(a.y, b.y) <= box.maxY && Math.max(a.y, b.y) >= box.minY,
      )
      const text = (list: readonly unknown[]): readonly string[] => list.map((edge) => JSON.stringify(edge)).toSorted()
      expect(text(regionOf(outlines).edgesIn(box)), `round ${round}`).toEqual(text(expected))
    }
  })

  test('is not slowed down by one edge from top to bottom among thousands of short ones', () => {
    const outlines = speckledPage(createDice(63), 20_000).map(({ points }) => points)
    const { ms } = timed(() => {
      const { spansAt } = regionOf(outlines, 'evenodd')
      for (let y = 0; y < 100; y += 0.05) spansAt(y)
    })
    expect(ms).toBeLessThan(400)
  })
})

describe('hatching below a detailed area', () => {
  test('stays fast when that area has a frame around the page', () => {
    const dice = createDice(64)
    const flats = Array.from({ length: 60 }, () => ({ strokes: [square(dice.number(0, 70), dice.number(0, 70), 30)], fill: 'nonzero' as const }))
    const top = { strokes: speckledPage(dice, 8_000), fill: null, cover: 'evenodd' as const }
    const { result, ms } = timed(() => hatchShapes([...flats, top], { angleDeg: 45, spacing: 0.4 }))
    expect(result.reduce((sum, stroke) => sum + inkLength(stroke), 0)).toBeGreaterThan(1000)
    expect(ms).toBeLessThan(700)
  })
})
