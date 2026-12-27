// @vitest-environment jsdom
import { describe, expect, test } from 'vitest'
import type { ImportWarning, Point, SubPath } from '../../core/types'
import { parseSvgDocument } from './document'
import { outlineOf } from './shapes'
import { createStyles, INITIAL_STYLE } from './style'
import { createWarningTally } from './warnings'

interface Reading {
  readonly subPaths: readonly SubPath[]
  readonly warnings: readonly ImportWarning[]
}

/** Reads one shape inside a viewport of 200 by 100. */
function read(markup: string): Reading {
  const element = parseSvgDocument(`<svg>${markup}</svg>`).children[0]
  const { style } = createStyles(element).of(element, INITIAL_STYLE)
  const { warn, list } = createWarningTally()
  const subPaths = outlineOf(element, { style, viewport: { width: 200, height: 100 }, warn })
  return { subPaths, warnings: list() }
}

const at = (x: number, y: number): Point => ({ x, y })
const lines = (closed: boolean, ...points: readonly Point[]): SubPath => ({
  start: points[0],
  segments: points.slice(1).map((to) => ({ kind: 'line', to })),
  closed,
})
const bad = (detail: string): ImportWarning => ({ code: 'bad-value', detail, count: 1 })

/** Where the pieces of a subpath meet. */
const joints = ({ start, segments }: SubPath): readonly Point[] => [start, ...segments.map(({ to }) => to)]

describe('rect', () => {
  test('is four exact corners, clockwise from the top left', () => {
    expect(read('<rect x="10" y="20" width="30" height="40"/>')).toEqual({
      subPaths: [lines(true, at(10, 20), at(40, 20), at(40, 60), at(10, 60))],
      warnings: [],
    })
  })

  test('starts at 0,0 when no place is given, and takes percentages of the viewport', () => {
    expect(read('<rect width="50%" height="50%"/>').subPaths).toEqual([
      lines(true, at(0, 0), at(100, 0), at(100, 50), at(0, 50)),
    ])
  })

  test('has rounded corners that touch the sides exactly', () => {
    const [subPath] = read('<rect x="10" y="10" width="100" height="50" rx="20" ry="10"/>').subPaths
    expect(subPath.closed).toBe(true)
    expect(subPath.segments.map(({ kind }) => kind).join(' ')).toBe(
      'line cubic cubic line cubic cubic line cubic cubic line cubic cubic',
    )
    const corners = joints(subPath).filter((_, index) => index % 3 !== 2)
    expect(corners).toEqual([
      at(30, 10),
      at(90, 10),
      at(110, 20),
      at(110, 50),
      at(90, 60),
      at(30, 60),
      at(10, 50),
      at(10, 20),
      at(30, 10),
    ])
  })

  test.each([
    ['only rx', 'rx="5"', 'rx="5" ry="5"'],
    ['only ry', 'ry="5"', 'rx="5" ry="5"'],
    ['auto', 'rx="auto" ry="5"', 'rx="5" ry="5"'],
    ['radii that are too large', 'rx="80" ry="70"', 'rx="50" ry="25"'],
    ['a percentage, which stays the same length in the other direction', 'rx="10%"', 'rx="20" ry="20"'],
    ['a zero radius, which leaves the corners square', 'rx="0" ry="5"', ''],
  ])('%s', (_, written, meant) => {
    const rect = (radii: string): string => `<rect width="100" height="50" ${radii}/>`
    expect(read(rect(written)).subPaths).toEqual(read(rect(meant)).subPaths)
  })

  test('ignores a negative radius with a warning', () => {
    const { subPaths, warnings } = read('<rect width="100" height="50" rx="-5"/>')
    expect(subPaths[0].segments).toHaveLength(3)
    expect(warnings).toEqual([bad('rx')])
  })

  test('is nothing without a width or a height', () => {
    expect(read('<rect width="10"/>')).toEqual({ subPaths: [], warnings: [] })
    expect(read('<rect width="0" height="10"/>')).toEqual({ subPaths: [], warnings: [] })
    expect(read('<rect width="-5" height="10"/>')).toEqual({ subPaths: [], warnings: [bad('width')] })
    expect(read('<rect width="wide" height="10"/>')).toEqual({ subPaths: [], warnings: [bad('width')] })
  })

  test('can get its geometry from CSS, which beats the attributes', () => {
    const { subPaths } = read('<rect x="1" width="10" height="10" style="x: 5px; width: 20px; height: auto"/>')
    // An automatic height is not the attribute's height: it is none at all.
    expect(subPaths).toEqual([])
    expect(read('<rect x="1" width="10" height="10" style="x: 5px; width: 20px"/>').subPaths).toEqual([
      lines(true, at(5, 0), at(25, 0), at(25, 10), at(5, 10)),
    ])
  })
})

describe('circle and ellipse', () => {
  test('a circle has eight cubics and exact outermost points', () => {
    const [subPath] = read('<circle cx="50" cy="40" r="30"/>').subPaths
    expect(subPath.closed).toBe(true)
    expect(subPath.segments.map(({ kind }) => kind)).toEqual(Array.from({ length: 8 }, () => 'cubic'))
    expect(joints(subPath).filter((_, index) => index % 2 === 0)).toEqual([
      at(80, 40),
      at(50, 70),
      at(20, 40),
      at(50, 10),
      at(80, 40),
    ])
  })

  test('an ellipse has its own radius in each direction', () => {
    const [subPath] = read('<ellipse cx="50" cy="40" rx="30" ry="10"/>').subPaths
    expect(joints(subPath)[2]).toEqual(at(50, 50))
    expect(joints(subPath)[4]).toEqual(at(20, 40))
  })

  test('a percentage radius is taken of the diagonal', () => {
    const [subPath] = read('<circle r="10%"/>').subPaths
    expect(subPath.start.x).toBeCloseTo(Math.sqrt((200 ** 2 + 100 ** 2) / 2) / 10, 9)
  })

  test('an ellipse with one radius is a circle', () => {
    expect(read('<ellipse rx="7"/>').subPaths).toEqual(read('<circle r="7"/>').subPaths)
    expect(read('<ellipse ry="7"/>').subPaths).toEqual(read('<circle r="7"/>').subPaths)
  })

  test.each(['<circle/>', '<circle r="0"/>', '<ellipse/>', '<ellipse rx="5" ry="0"/>'])('%s is nothing', (markup) => {
    expect(read(markup)).toEqual({ subPaths: [], warnings: [] })
  })

  test('a negative radius is a mistake', () => {
    expect(read('<circle r="-3"/>')).toEqual({ subPaths: [], warnings: [bad('r')] })
  })
})

describe('line', () => {
  test('goes from one point to the other and stays open', () => {
    expect(read('<line x1="1" y1="2" x2="50%" y2="50%"/>').subPaths).toEqual([lines(false, at(1, 2), at(100, 50))])
  })

  test('starts and ends at 0,0 unless told otherwise', () => {
    expect(read('<line x2="5"/>').subPaths).toEqual([lines(false, at(0, 0), at(5, 0))])
  })

  test('is a dot when both ends are the same', () => {
    expect(read('<line x1="5" y1="5" x2="5" y2="5"/>').subPaths).toEqual([lines(false, at(5, 5))])
  })

  test('uses 0 for a coordinate that makes no sense, and says so', () => {
    expect(read('<line x1="5" y1="x" x2="9"/>')).toEqual({
      subPaths: [lines(false, at(5, 0), at(9, 0))],
      warnings: [bad('y1')],
    })
  })
})

describe('a length', () => {
  test('that is empty is one that is missing', () => {
    expect(read('<rect x="" y=" " width="10" height="10" rx="" ry=""/>')).toEqual({
      subPaths: [lines(true, at(0, 0), at(10, 0), at(10, 10), at(0, 10))],
      warnings: [],
    })
    expect(read('<rect width="" height="10"/>')).toEqual({ subPaths: [], warnings: [] })
  })
})

describe('polyline and polygon', () => {
  test('a polyline stays open, a polygon is closed', () => {
    const corners = [at(0, 0), at(10, 0), at(10, 10)]
    expect(read('<polyline points="0,0 10,0 10,10"/>').subPaths).toEqual([lines(false, ...corners)])
    expect(read('<polygon points="0 0,10 0,10 10"/>').subPaths).toEqual([lines(true, ...corners)])
  })

  test('a coordinate without a partner is left out', () => {
    expect(read('<polyline points="0,0 10,0 10"/>')).toEqual({
      subPaths: [lines(false, at(0, 0), at(10, 0))],
      warnings: [bad('points')],
    })
  })

  test('is drawn up to the first thing that is not a number', () => {
    expect(read('<polyline points="0,0 10,0 x,10 20,20"/>')).toEqual({
      subPaths: [lines(false, at(0, 0), at(10, 0))],
      warnings: [bad('points')],
    })
  })

  test('with a single point is a dot only when it is closed, as in browsers', () => {
    expect(read('<polygon points="5,5"/>').subPaths).toEqual([lines(false, at(5, 5))])
    expect(read('<polyline points="5,5"/>').subPaths).toEqual([])
  })

  test.each(['<polyline/>', '<polygon points=""/>'])('%s is nothing', (markup) => {
    expect(read(markup)).toEqual({ subPaths: [], warnings: [] })
  })
})

describe('path', () => {
  test('is read from its data', () => {
    expect(read('<path d="M1 2h3"/>')).toEqual({ subPaths: [lines(false, at(1, 2), at(4, 2))], warnings: [] })
    expect(read('<path/>')).toEqual({ subPaths: [], warnings: [] })
  })

  test('keeps what comes before a mistake and warns', () => {
    expect(read('<path d="M1 2h3 oops"/>')).toEqual({
      subPaths: [lines(false, at(1, 2), at(4, 2))],
      warnings: [{ code: 'bad-path', detail: 'path', count: 1 }],
    })
  })
})
