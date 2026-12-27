import { describe, expect, test } from 'vitest'
import type { InkField } from './ink'
import { inkField, stepsAround } from './ink'
import { addGrain, at, blankPage, circle, drawLines } from './test-pictures'
import { thin } from './thin'

const OPTIONS = { threshold: 128, invert: false, minSize: 0 }

/** Counts connected patches of the cells for which `isMember` holds. */
function countPatches({ values }: InkField, steps: readonly number[], isMember: (cell: number) => boolean): number {
  const seen = new Set<number>()
  let patches = 0
  for (const start of values.keys()) {
    if (seen.has(start) || !isMember(start)) continue
    patches++
    const queue = [start]
    seen.add(start)
    for (const cell of queue) {
      for (const next of steps.map((step) => cell + step)) {
        if (next < 0 || next >= values.length || seen.has(next) || !isMember(next)) continue
        seen.add(next)
        queue.push(next)
      }
    }
  }
  return patches
}

const straight = (stride: number): readonly number[] => stepsAround(stride).filter((_, i) => i % 2 === 0)

const pictures = {
  'thick lines and a ring': drawLines(blankPage(60, 60), [
    { points: [at(8, 8), at(50, 45)], radius: 3.5 },
    { points: [at(8, 50), at(50, 10)], radius: 2 },
    { points: circle(at(30, 30), 20), radius: 1.5, closed: true },
  ]),
  noise: addGrain(blankPage(50, 50, 128), 100, 3),
  'a solid block': drawLines(blankPage(40, 40), [{ points: [at(15, 15), at(25, 25)], radius: 9 }]),
  'a two pixel square': drawLines(blankPage(8, 8), [{ points: [at(4, 4)], radius: 1.2 }]),
}

describe.each(Object.entries(pictures))('thinning %s', (_name, page) => {
  const field = inkField(page, OPTIONS)
  const around = stepsAround(field.stride)
  const line = thin(field)
  const isLine = (cell: number): boolean => line[cell] === 1

  test('only removes ink', () => {
    expect([...line.keys()].every((cell) => !isLine(cell) || field.values[cell] > 0)).toBe(true)
  })

  test('keeps every mark in one piece and every hole open', () => {
    expect(countPatches(field, around, isLine)).toBe(countPatches(field, around, (cell) => field.values[cell] > 0))
    expect(countPatches(field, straight(field.stride), (cell) => !isLine(cell))).toBe(
      countPatches(field, straight(field.stride), (cell) => field.values[cell] < 0),
    )
  })

  test('leaves lines one cell wide', () => {
    const solidSquares = [...line.keys()].filter((cell) =>
      [0, 1, field.stride, field.stride + 1].every((step) => isLine(cell + step)),
    )
    expect(solidSquares.length).toBeLessThanOrEqual(3)
  })
})

test('thinning leaves the field as it was', () => {
  const field = inkField(pictures['a solid block'], OPTIONS)
  const before = field.values.slice()
  thin(field)
  expect(field.values).toEqual(before)
})
