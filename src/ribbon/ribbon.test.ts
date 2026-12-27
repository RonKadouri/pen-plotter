import { describe, expect, test } from 'vitest'
import type { Point, SubPath } from '../core/types'
import { circle, line, roundedLoop, roundedPath, toPathData } from './paths'
import { makeRibbon } from './ribbon'

const NIB = 6

const pointOnCubic = (from: Point, c1: Point, c2: Point, to: Point, t: number): Point => {
  const s = 1 - t
  const mix = (a: number, b: number, c: number, d: number): number =>
    s ** 3 * a + 3 * s ** 2 * t * b + 3 * s * t ** 2 * c + t ** 3 * d
  return { x: mix(from.x, c1.x, c2.x, to.x), y: mix(from.y, c1.y, c2.y, to.y) }
}

const flatten = ({ start, segments }: SubPath): readonly Point[] =>
  segments.reduce<readonly Point[]>((points, segment) => {
    const from = points[points.length - 1] ?? start
    if (segment.kind === 'line') return [...points, segment.to]
    const steps = Array.from({ length: 64 }, (_, i) => pointOnCubic(from, segment.c1, segment.c2, segment.to, (i + 1) / 64))
    return [...points, ...steps]
  }, [start])

const areaOf = (path: SubPath): number => {
  const points = flatten(path)
  return Math.abs(points.reduce((sum, a, i) => {
    const b = points[(i + 1) % points.length] ?? a
    return sum + a.x * b.y - b.x * a.y
  }, 0)) / 2
}

const spanOf = (path: SubPath, axis: 'x' | 'y'): readonly [number, number] => {
  const values = flatten(path).map((point) => point[axis])
  return [Math.min(...values), Math.max(...values)]
}

describe('makeRibbon', () => {
  test('a horizontal line becomes one bold bar as tall as the nib', () => {
    const { bands, hairs } = makeRibbon(line({ x: 0, y: 0 }, { x: 50, y: 0 }), NIB)
    expect(bands).toHaveLength(1)
    expect(areaOf(bands[0]!)).toBeCloseTo(50 * NIB, 6)
    expect(hairs).toHaveLength(0)
  })

  test('a vertical line stays a hairline', () => {
    const { bands, hairs } = makeRibbon(line({ x: 10, y: 0 }, { x: 10, y: 40 }), NIB)
    expect(bands).toHaveLength(0)
    expect(hairs).toHaveLength(1)
    expect(spanOf(hairs[0]!, 'x')).toEqual([10, 10])
    expect(spanOf(hairs[0]!, 'y')).toEqual([0, 40 + NIB])
  })

  test('a rounded loop has a bold top, a bold bottom and two hairline sides', () => {
    const { bands, hairs } = makeRibbon(roundedLoop({ x: 0, y: 0, width: 80, height: 60, radius: 15 }), NIB)
    expect(bands).toHaveLength(2)
    expect(hairs).toHaveLength(2)
  })

  test('the band covers exactly the width it runs across times the nib', () => {
    const { bands } = makeRibbon(roundedLoop({ x: 0, y: 0, width: 80, height: 60, radius: 15 }), NIB)
    for (const band of bands) expect(areaOf(band)).toBeCloseTo(80 * NIB, 1)
  })

  test('hairlines start where the band ends, so nothing is drawn twice', () => {
    const { hairs } = makeRibbon(roundedLoop({ x: 0, y: 0, width: 80, height: 60, radius: 15 }), NIB)
    for (const hair of hairs) {
      const [top, bottom] = spanOf(hair, 'y')
      expect(top).toBeCloseTo(15 + NIB, 6)
      expect(bottom).toBeCloseTo(60 - 15, 6)
    }
  })

  test('a side shorter than the nib leaves no hairline', () => {
    const { hairs } = makeRibbon(roundedLoop({ x: 0, y: 0, width: 80, height: 34, radius: 15 }), NIB)
    expect(hairs).toHaveLength(0)
  })

  test('a circle becomes two crescents', () => {
    const { bands, hairs } = makeRibbon(circle({ x: 0, y: 0 }, 20), NIB)
    expect(bands).toHaveLength(2)
    expect(hairs).toHaveLength(0)
    for (const band of bands) expect(areaOf(band)).toBeCloseTo(40 * NIB, 0)
  })

  test('an open path that turns back gives one band for each direction', () => {
    const path = roundedPath([{ x: 0, y: 0 }, { x: 60, y: 0 }, { x: 60, y: 40 }, { x: 10, y: 40 }], 10)
    const { bands, hairs } = makeRibbon(path, NIB)
    expect(bands.map((band) => Math.round(areaOf(band)))).toEqual([60 * NIB, 50 * NIB])
    expect(hairs).toHaveLength(1)
  })

  test('every band is a closed outline', () => {
    const { bands } = makeRibbon(circle({ x: 0, y: 0 }, 20), NIB)
    expect(bands.every((band) => band.closed)).toBe(true)
  })
})

describe('roundedPath', () => {
  test('never lets a corner eat more than half of a short side', () => {
    const path = roundedPath([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 50 }], 30)
    const points = flatten(path)
    expect(points.every((point) => point.x >= -1e-9 && point.x <= 10 + 1e-9)).toBe(true)
    expect(points.at(-1)).toEqual({ x: 10, y: 50 })
  })

  test('leaves a straight run alone', () => {
    const path = roundedPath([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 20, y: 0 }], 4)
    expect(flatten(path).every((point) => Math.abs(point.y) < 1e-9)).toBe(true)
  })
})

describe('toPathData', () => {
  test('writes compact SVG path data', () => {
    expect(toPathData([line({ x: 0, y: 0 }, { x: 10.123456, y: 5 })])).toBe('M0 0L10.12 5')
  })

  test('closes closed paths and separates several', () => {
    const square = roundedLoop({ x: 0, y: 0, width: 10, height: 10, radius: 0 })
    expect(toPathData([square, square]).match(/Z/g)).toHaveLength(2)
  })
})
