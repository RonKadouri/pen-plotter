import { describe, expect, test } from 'vitest'
import { bucketKey, specificity } from './selectors'

const ID = 1_000_000
const CLASS = 1000
const TYPE = 1

describe('specificity', () => {
  test.each([
    ['*', 0],
    ['path', TYPE],
    ['svg > g path', 3 * TYPE],
    ['.a', CLASS],
    ['.a.b', 2 * CLASS],
    ['path.a', CLASS + TYPE],
    ['#a', ID],
    ['#a .b path', ID + CLASS + TYPE],
    ['[fill="a.b#c"]', CLASS],
    ['path[d]:first-child', 2 * CLASS + TYPE],
    ['path::before', 2 * TYPE],
    ['g:not(.a, #b)', ID + TYPE],
    [':is(path, .a) line', CLASS + TYPE],
    [':where(#a, .b)', 0],
    ['path:nth-child(2n + 1)', CLASS + TYPE],
    [':nth-child(1 of .a)', 2 * CLASS],
    [':nth-last-child(2n + 1 of g, #a)', CLASS + ID],
    ['.שכבה', CLASS],
    ['.\\31 23', CLASS],
  ])('of %s', (selector, expected) => {
    expect(specificity(selector)).toBe(expected)
  })
})

describe('bucketKey', () => {
  test.each([
    ['.st0', '.st0'],
    ['svg .st0', '.st0'],
    ['g > path.a.b', '.a'],
    ['g path#x.a', '#x'],
    ['.a path', 'path'],
    ['.svglite line', 'line'],
    ['path:not(.a)', 'path'],
    ['path[class=".b"]', 'path'],
    ['.שכבה-1', '.שכבה-1'],
    ['*', '*'],
    [':root', '*'],
    ['.a *', '*'],
    [':is(.a, .b)', '*'],
    ['.\\31 23', '*'],
    ['*|path', '*'],
    ['g [data-guide]', '*'],
    ['g > [data-guide]', '*'],
    ['#layer [class~="hidden"]', '*'],
    ['g [data-a][data-b="]"].c', '.c'],
    ['[data-a] path', 'path'],
    ['g [data-a]:first-child', '*'],
  ])('of %s is %s', (selector, expected) => {
    expect(bucketKey(selector)).toBe(expected)
  })
})
