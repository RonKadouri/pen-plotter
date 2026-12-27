import { describe, expect, test } from 'vitest'
import { readNumbers } from './numbers'

describe('readNumbers', () => {
  test.each([
    ['1 2 3', [1, 2, 3]],
    ['1,2, 3 ,4', [1, 2, 3, 4]],
    ['  1\n\t2  ', [1, 2]],
    ['1-2+3', [1, -2, 3]],
    ['.5.5-.5', [0.5, 0.5, -0.5]],
    ['1e2 1E-2 -1.5e+1', [100, 0.01, -15]],
    ['010 00', [10, 0]],
    ['5. 6.', [5, 6]],
    ['', []],
  ])('reads all of %j', (text, numbers) => {
    expect(readNumbers(text)).toEqual({ numbers, isComplete: true })
  })

  test.each([
    ['1 2 x 3', [1, 2]],
    ['1,,2', [1]],
    [',1', []],
    ['1 2,', [1, 2]],
    ['1 2px', [1, 2]],
    ['1 1e999', [1]],
    ['1 2.5e', [1]],
    ['1 25e+ 3', [1]],
    ['NaN', []],
  ])('stops at the first thing that is not a number in %j', (text, numbers) => {
    expect(readNumbers(text)).toEqual({ numbers, isComplete: false })
  })
})
