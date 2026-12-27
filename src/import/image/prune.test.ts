import { describe, expect, test } from 'vitest'
import type { Graph } from './graph'
import { degrees, skeletonGraph } from './graph'
import { prune } from './prune'
import type { PaintedLine } from './test-pictures'
import { at, inkOf } from './test-pictures'
import { thin } from './thin'

const SIZE = 120

function pruned(lines: readonly PaintedLine[], grain = 0): Graph {
  const ink = inkOf(lines, SIZE, grain)
  return prune(skeletonGraph(thin(ink), ink.stride), ink)
}

const bar: PaintedLine = { points: [at(20, 60), at(100, 60)], radius: 5 }

describe('prune', () => {
  test('drops a bump that sticks out by less than a third of the line width', () => {
    const { branches } = pruned([bar, { points: [at(60, 60), at(60, 53.7)], radius: 2 }])
    expect(branches).toHaveLength(1)
  })

  test('keeps a side line that is clearly longer than the line is wide', () => {
    const { branches } = pruned([bar, { points: [at(60, 60), at(60, 40)], radius: 3 }])
    expect(branches).toHaveLength(3)
  })

  test('drops the diagonals into the corners of a square end', () => {
    const slab = Array.from({ length: 11 }, (_, i) => ({ points: [at(20, 54.5 + i), at(100, 54.5 + i)], radius: 0.5 }))
    const { branches } = pruned(slab)
    expect(branches).toHaveLength(1)
    const rows = branches[0].cells.map((cell) => Math.floor(cell / (SIZE + 2)))
    expect(Math.max(...rows) - Math.min(...rows)).toBeLessThanOrEqual(1)
  })

  test('leaves no hairs on a rough line', () => {
    const { branches } = pruned([bar], 120)
    expect(branches).toHaveLength(1)
  })

  test.each([
    [6, 8],
    [16, 12],
    [24, 14],
  ])('keeps the thin stem on a solid blob (radius %i, stem %i pixels long)', (radius, length) => {
    const top = 80 - radius - length
    const { branches } = pruned([
      { points: [at(60, 80)], radius },
      { points: [at(60, 80), at(60, top)], radius: 1.4 },
    ])
    expect(branches).toHaveLength(1)
    const rows = branches[0].cells.map((cell) => Math.floor(cell / (SIZE + 2)))
    expect(Math.min(...rows)).toBeLessThan(top + 4)
  })

  test('keeps the short rays of a solid sun', () => {
    const ray = (angle: number): PaintedLine => ({
      points: [30, 42].map((far) => at(60 + far * Math.cos(angle), 60 + far * Math.sin(angle))),
      radius: 1.5,
    })
    const rays = Array.from({ length: 9 }, (_, i) => ray((2 * Math.PI * i) / 9))
    const { branches } = pruned([{ points: [at(60, 60)], radius: 30 }, ...rays])
    const freeEnds = [...degrees(branches).values()].filter((count) => count === 1)
    expect(freeEnds).toHaveLength(9)
  })

  test('leaves no hairs on a rough solid area', () => {
    const solid = { points: [at(60, 60)], radius: 40 }
    const bristle = { points: [at(60, 20), at(60, 13)], radius: 0.7 }
    for (const { branches, dots } of [pruned([solid], 120), pruned([solid, bristle])]) {
      expect(branches).toEqual([])
      expect(dots).toHaveLength(1)
    }
  })

  test('turns a blob into a dot and never loses it', () => {
    const { branches, dots } = pruned([{ points: [at(50, 50), at(52, 50)], radius: 8 }])
    expect(branches).toEqual([])
    expect(dots).toHaveLength(1)
  })

  test('turns a solid triangle into a dot, not into nothing', () => {
    const rows = Array.from({ length: 40 }, (_, i) => ({
      points: [at(60 - i / 1.8, 30 + i), at(60 + i / 1.8, 30 + i)],
      radius: 0.7,
    }))
    const { branches, dots } = pruned(rows)
    expect(branches).toEqual([])
    expect(dots).toHaveLength(1)
  })
})
