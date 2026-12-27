import { describe, expect, test } from 'vitest'
import { edgeDistance } from './distance'
import type { InkField } from './ink'
import { inkField } from './ink'
import { addGrain, at, blankPage, drawLines } from './test-pictures'

const OPTIONS = { threshold: 128, invert: false, minSize: 0 }

function bruteForce({ stride, values }: InkField): readonly number[] {
  const paper = [...values.keys()].filter((cell) => values[cell] < 0)
  return Array.from(values, (value, cell) => {
    if (value < 0) return 0
    const x = cell % stride
    const y = Math.floor(cell / stride)
    return Math.min(...paper.map((other) => Math.hypot((other % stride) - x, Math.floor(other / stride) - y)))
  })
}

const expectSame = (field: InkField): void => {
  const expected = bruteForce(field)
  const actual = edgeDistance(field)
  const worst = Math.max(...expected.map((value, cell) => Math.abs(value - actual[cell])))
  expect(worst).toBeLessThan(1e-4)
}

describe('edgeDistance', () => {
  test('is exact on lines and blobs', () => {
    const page = drawLines(blankPage(40, 30), [
      { points: [at(5, 5), at(34, 24)], radius: 3 },
      { points: [at(28, 8)], radius: 6 },
    ])
    expectSame(inkField(page, OPTIONS))
  })

  test('is exact on noise', () => {
    expectSame(inkField(addGrain(blankPage(30, 30, 110), 60, 1), OPTIONS))
  })

  test('reaches the middle of a solid page', () => {
    expectSame(inkField(blankPage(21, 14, 0), OPTIONS))
  })
})
