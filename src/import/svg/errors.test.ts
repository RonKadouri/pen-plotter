import { describe, expect, test } from 'vitest'
import { ImportError, withinLimits } from './errors'

const failWith = (error: Error) => () => {
  throw error
}

describe('withinLimits', () => {
  test('passes a result through', () => {
    expect(withinLimits(() => 5)).toBe(5)
  })

  test('blames the file when the browser runs out of stack, which Firefox calls by another name', () => {
    const overflow = new RangeError('Maximum call stack size exceeded')
    const recursion = Object.assign(new Error('too much recursion'), { name: 'InternalError' })
    for (const cause of [overflow, recursion]) {
      expect(() => withinLimits(failWith(cause))).toThrow(expect.objectContaining({ code: 'too-complex', cause }))
    }
  })

  test('leaves every other error as it is', () => {
    const errors = [new ImportError('bad-xml', 'broken'), new TypeError('a bug')]
    for (const error of errors) expect(() => withinLimits(failWith(error))).toThrow(error)
  })
})
