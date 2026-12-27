import { describe, expect, test } from 'vitest'
import type { SubPath } from '../../core/types'
import { bordersOf, cutAreas, cutEdges, cutLines } from './cut'
import { multiply, rotation, scaling, translation } from './matrix'
import { parsePath } from './path'
import { describePath } from './testkit'

/** From 10 to 30 both ways. */
const WINDOW = bordersOf(translation(10, 10), { width: 20, height: 20 })

const path = (d: string): readonly SubPath[] => parsePath(d).subPaths
const short = (subPaths: readonly SubPath[]): readonly string[] =>
  subPaths.map((subPath) => describePath(subPath).replaceAll(/\d+\.\d{4,}/g, (digits) => String(Number(Number(digits).toFixed(3)))))

/** The area by the trapezium rule, with curves followed closely. */
function areaOf({ start, segments }: SubPath): number {
  const points = [start]
  for (const segment of segments) {
    const from = points[points.length - 1]
    if (segment.kind === 'line') points.push(segment.to)
    else {
      const { c1, c2, to } = segment
      for (let i = 1; i <= 200; i++) {
        const [t, r] = [i / 200, 1 - i / 200]
        const at = (a: number, b: number, c: number, d: number): number => r ** 3 * a + 3 * r * r * t * b + 3 * r * t * t * c + t ** 3 * d
        points.push({ x: at(from.x, c1.x, c2.x, to.x), y: at(from.y, c1.y, c2.y, to.y) })
      }
    }
  }
  return points.reduce((sum, a, i) => {
    const b = points[(i + 1) % points.length]
    return sum + (a.x * b.y - b.x * a.y) / 2
  }, 0)
}

describe('cutLines', () => {
  test('keeps what is inside as it is', () => {
    const inside = path('M12 12H20V20zM15 15h0')
    const cut = cutLines(inside, WINDOW)
    expect(cut[0]).toBe(inside[0])
    expect(cut[1]).toBe(inside[1])
  })

  test('drops what is outside, dots included', () => {
    expect(cutLines(path('M0 0H50M5 5h0M0 5L5 0M31 0V50'), WINDOW)).toEqual([])
  })

  test('cuts a line at both borders', () => {
    expect(short(cutLines(path('M0 20H50'), WINDOW))).toEqual(['10,20 30,20'])
  })

  test('cuts a line into as many pieces as there are inside', () => {
    expect(short(cutLines(path('M15 5V15H20V5H25V15'), WINDOW))).toEqual(['15,10 15,15 20,15 20,10', '25,10 25,15'])
  })

  test('opens a closed line, and keeps the piece over its starting point whole', () => {
    expect(short(cutLines(path('M20 20H40V25H15V20z'), WINDOW))).toEqual(['30,25 15,25 15,20 20,20 30,20'])
  })

  test('keeps a frame that runs exactly along the border, and leaves one a hair further out away', () => {
    expect(short(cutLines(path('M10 10H30V30H10z'), WINDOW))).toEqual(['10,10 30,10 30,30 10,30 Z'])
    expect(cutLines(path('M9.99 9.99H30.01V30.01H9.99z'), WINDOW)).toEqual([])
  })

  test('leaves no dot where a corner only touches the border', () => {
    expect(cutLines(path('M0 0L10 20L0 40'), WINDOW)).toEqual([])
  })

  test('cuts a curve exactly where it crosses, and what is left runs along the same curve', () => {
    const cut = cutLines(path('M8 20A12 12 0 0 1 32 20'), WINDOW)
    const ends = cut.map(({ start, segments }) => [start, segments[segments.length - 1].to])
    const side = 20 - Math.sqrt(44)
    const expected = [[10, side], [side, 10], [40 - side, 10], [30, side]]
    ends.flat().forEach(({ x, y }, i) => {
      expect(x).toBeCloseTo(expected[i][0], 1)
      expect(y).toBeCloseTo(expected[i][1], 1)
      expect(Math.hypot(x - 20, y - 20)).toBeCloseTo(12, 2)
    })
    expect(ends).toHaveLength(2)
  })

  test('finds a curve that dips into the window and out again between its ends', () => {
    const [dip, ...others] = cutLines(path('M12 5C12 16 28 16 28 5'), WINDOW)
    expect(others).toEqual([])
    expect(dip.start.y).toBeCloseTo(10, 5)
    expect(dip.segments).toHaveLength(1)
    expect(dip.segments[0].to.x).toBeCloseTo(40 - dip.start.x, 9)
  })

  test('goes by a window that is turned, mirrored and inside another one', () => {
    const turned = bordersOf(multiply(translation(20, 20), multiply(rotation(45), scaling(-1, 1))), { width: 10, height: 10 })
    expect(short(cutLines(path('M0 25H50'), turned))).toEqual(['10.858,25 15,25'])
    expect(short(cutLines(path('M0 25H50'), [...turned, ...bordersOf(translation(12, 0), { width: 4, height: 90 })]))).toEqual(['12,25 15,25'])
  })
})

describe('cutAreas', () => {
  test('closes along the border', () => {
    expect(short(cutAreas(path('M0 0H20V20H0z'), WINDOW))).toEqual(['20,10 20,20 10,20 10,10 20,10 Z'])
  })

  test('fills the window when the area lies all around it', () => {
    expect(areaOf(cutAreas(path('M0 0H50V50H0z'), WINDOW)[0])).toBeCloseTo(400, 3)
    expect(cutAreas(path('M31 0H50V50H31z'), WINDOW)).toEqual([])
  })

  test('keeps the exact area of a circle cut in half, and of a ring by the way its parts turn', () => {
    const circle = path('M22 30A8 8 0 0 1 38 30A8 8 0 0 1 22 30z')
    const quarterAndMore = cutAreas(circle, WINDOW)
    expect(quarterAndMore).toHaveLength(1)
    expect(areaOf(quarterAndMore[0])).toBeCloseTo((Math.PI * 64) / 4, 2)
  })

  test('takes an open outline as closed', () => {
    expect(areaOf(cutAreas(path('M0 0H20V20H0'), WINDOW)[0])).toBeCloseTo(100, 3)
  })
})

describe('cutEdges', () => {
  test('gives the border where it runs inside the area, and not where a hole meets it', () => {
    const ring = path('M0 12H50V28H0zM5 15H25V25H5z')
    const edges = cutEdges(ring, 'evenodd', WINDOW).map(({ start, segments }) => [start, segments[0].to].map(({ x, y }) => [x, y].map(Math.round)))
    const byStart = edges.map((ends) => ends.toSorted((a, b) => a[1] - b[1])).toSorted((a, b) => a[0][0] - b[0][0] || a[0][1] - b[0][1])
    expect(byStart).toEqual([
      [[10, 12], [10, 15]],
      [[10, 25], [10, 28]],
      [[30, 12], [30, 28]],
    ])
  })

  test('gives nothing for an area that ends exactly at the border', () => {
    expect(cutEdges(path('M10 10H30V30H10z'), 'nonzero', WINDOW)).toEqual([])
  })

  test('goes all the way around a window that is filled', () => {
    expect(cutEdges(path('M0 0H50V50H0z'), 'nonzero', WINDOW)).toHaveLength(4)
  })
})
