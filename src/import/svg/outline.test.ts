import { describe, expect, test } from 'vitest'
import type { Point, SubPath } from '../../core/types'
import { scaling } from './matrix'
import type { Outline } from './outline'
import { createOutline, enclosesArea, extentOf, isFinitePath, mapSubPath } from './outline'

const at = (x: number, y: number): Point => ({ x, y })

function draw(instructions: (outline: Outline) => void): readonly SubPath[] {
  const outline = createOutline()
  instructions(outline)
  return outline.finish()
}

const polygon = (...points: readonly Point[]): SubPath => ({
  start: points[0],
  segments: points.slice(1).map((to) => ({ kind: 'line', to })),
  closed: true,
})

describe('createOutline', () => {
  test('collects lines into a subpath', () => {
    const subPaths = draw(({ moveTo, lineTo, close }) => {
      moveTo(at(0, 0))
      lineTo(at(10, 0))
      lineTo(at(10, 10))
      close()
    })
    expect(subPaths).toEqual([polygon(at(0, 0), at(10, 0), at(10, 10))])
  })

  test('forgets a move that is not followed by a line', () => {
    const subPaths = draw(({ moveTo, lineTo }) => {
      moveTo(at(1, 1))
      moveTo(at(0, 0))
      lineTo(at(5, 0))
      moveTo(at(9, 9))
    })
    expect(subPaths).toEqual([{ start: at(0, 0), segments: [{ kind: 'line', to: at(5, 0) }], closed: false }])
  })

  test('keeps a line of no length as a dot', () => {
    const dot = [{ start: at(5, 5), segments: [], closed: false }]
    expect(draw(({ moveTo, close }) => [moveTo(at(5, 5)), close()])).toEqual(dot)
    expect(draw(({ moveTo, lineTo }) => [moveTo(at(5, 5)), lineTo(at(5, 5))])).toEqual(dot)
    expect(draw(({ moveTo, cubicTo }) => [moveTo(at(5, 5)), cubicTo(at(5, 5), at(5, 5), at(5, 5))])).toEqual(dot)
  })

  test('closing twice is closing once', () => {
    const subPaths = draw(({ moveTo, lineTo, close }) => {
      moveTo(at(0, 0))
      lineTo(at(10, 0))
      lineTo(at(10, 10))
      close()
      close()
    })
    expect(subPaths).toEqual([polygon(at(0, 0), at(10, 0), at(10, 10))])
    expect(draw(({ close }) => close())).toEqual([])
  })

  test('drops segments of no length from a longer line, but not a loop that comes back', () => {
    const [subPath] = draw(({ moveTo, lineTo, cubicTo }) => {
      moveTo(at(0, 0))
      lineTo(at(0, 0))
      lineTo(at(5, 0))
      cubicTo(at(9, 0), at(5, 9), at(5, 0))
    })
    expect(subPath.segments.map(({ kind }) => kind)).toEqual(['line', 'cubic'])
  })

  test('goes on from the start of the subpath after closing it', () => {
    const subPaths = draw(({ moveTo, lineTo, close, position }) => {
      moveTo(at(1, 1))
      lineTo(at(5, 1))
      lineTo(at(5, 5))
      close()
      expect(position()).toEqual(at(1, 1))
      lineTo(at(0, 9))
    })
    expect(subPaths[1]).toEqual({ start: at(1, 1), segments: [{ kind: 'line', to: at(0, 9) }], closed: false })
  })

  test('raises a quadratic curve to the same curve as a cubic', () => {
    const [{ segments }] = draw(({ moveTo, quadraticTo }) => [moveTo(at(0, 0)), quadraticTo(at(30, 60), at(90, 0))])
    expect(segments).toEqual([{ kind: 'cubic', c1: at(20, 40), c2: at(50, 40), to: at(90, 0) }])
  })
})

describe('enclosesArea', () => {
  test.each([
    ['a triangle', polygon(at(0, 0), at(10, 0), at(5, 5))],
    ['a very thin triangle', polygon(at(0, 0), at(100, 0), at(50, 0.001))],
    ['a triangle far from the origin', polygon(at(1e6, 1e6), at(1e6 + 1, 1e6), at(1e6, 1e6 + 1))],
    [
      'a single bend',
      { start: at(0, 0), segments: [{ kind: 'cubic', c1: at(0, 5), c2: at(9, 5), to: at(9, 0) }], closed: false },
    ],
  ] satisfies readonly (readonly [string, SubPath])[])('is true for %s', (_, subPath) => {
    expect(enclosesArea(subPath)).toBe(true)
  })

  test.each([
    ['a dot', { start: at(3, 3), segments: [], closed: false }],
    ['a line', polygon(at(0, 0), at(10, 5))],
    ['points on one line', polygon(at(0, 0), at(0.1, 0.2), at(0.3, 0.6), at(-1, -2))],
    [
      'a curve that is really straight',
      { start: at(0, 0), segments: [{ kind: 'cubic', c1: at(1, 1), c2: at(2, 2), to: at(3, 3) }], closed: false },
    ],
  ] satisfies readonly (readonly [string, SubPath])[])('is false for %s', (_, subPath) => {
    expect(enclosesArea(subPath)).toBe(false)
  })
})

describe('mapSubPath', () => {
  test('moves every point, the control points included', () => {
    const subPath: SubPath = {
      start: at(1, 1),
      segments: [
        { kind: 'line', to: at(2, 2) },
        { kind: 'cubic', c1: at(3, 3), c2: at(4, 4), to: at(5, 5) },
      ],
      closed: true,
    }
    expect(mapSubPath(subPath, scaling(2, 3))).toEqual({
      start: at(2, 3),
      segments: [
        { kind: 'line', to: at(4, 6) },
        { kind: 'cubic', c1: at(6, 9), c2: at(8, 12), to: at(10, 15) },
      ],
      closed: true,
    })
  })
})

describe('measuring', () => {
  test('extentOf is the longer side of the box around all points', () => {
    expect(extentOf(polygon(at(0, 0), at(3, 0), at(3, 7)))).toBe(7)
    expect(extentOf({ start: at(5, 5), segments: [], closed: false })).toBe(0)
  })

  test('isFinitePath notices a coordinate that ran out of range', () => {
    expect(isFinitePath(polygon(at(0, 0), at(3, 0)))).toBe(true)
    expect(isFinitePath(polygon(at(0, 0), at(Infinity, 0)))).toBe(false)
    expect(isFinitePath(polygon(at(0, Number.NaN), at(1, 0)))).toBe(false)
  })
})
