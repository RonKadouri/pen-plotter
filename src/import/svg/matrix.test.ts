import { describe, expect, test } from 'vitest'
import { applyMatrix, isFlat, multiply, rotation, scaling, skewing, translation } from './matrix'
import type { Matrix } from './matrix'

const at = (matrix: Matrix, x: number, y: number): readonly number[] => {
  const point = applyMatrix(matrix, { x, y })
  return [point.x, point.y].map((value) => Math.round(value * 1e9) / 1e9 + 0)
}

describe('matrix', () => {
  test('moves, scales and turns a point', () => {
    expect(at(translation(5, 7), 1, 2)).toEqual([6, 9])
    expect(at(scaling(2, 3), 1, 2)).toEqual([2, 6])
    expect(at(rotation(90), 1, 0)).toEqual([0, 1])
    expect(at(skewing(45, 0), 1, 2)).toEqual([3, 2])
    expect(at(skewing(0, 45), 1, 2)).toEqual([1, 3])
  })

  test('multiply applies the inner matrix first', () => {
    expect(at(multiply(translation(10, 0), scaling(2, 2)), 1, 1)).toEqual([12, 2])
    expect(at(multiply(scaling(2, 2), translation(10, 0)), 1, 1)).toEqual([22, 2])
  })

  test('knows when a matrix flattens everything', () => {
    expect(isFlat(rotation(33))).toBe(false)
    expect(isFlat(scaling(1, 0))).toBe(true)
    expect(isFlat([1, 1, 1, 1, 0, 0])).toBe(true)
  })

  test('does not mistake a matrix that is out of range for a flat one, which would hide the problem', () => {
    expect(isFlat(scaling(1e200, 1e200))).toBe(false)
    expect(isFlat(scaling(Number.NaN, 1))).toBe(false)
  })
})
