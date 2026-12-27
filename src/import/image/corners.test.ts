import { describe, expect, test } from 'vitest'
import type { Point } from '../../core/types'
import { findCorners } from './corners'
import type { Sample } from './probe'
import { at, circle, distance, samplesAlong } from './test-pictures'

const REACH = 3

const measured = (points: readonly Point[]): readonly Sample[] => samplesAlong(points, REACH)

/** Moves the samples near a corner inwards, the way thinning cuts it. */
const cutCorner = (samples: readonly Sample[], corner: Point, inwards: Point): readonly Sample[] =>
  samples.map((sample) => {
    const share = Math.max(0, 1 - distance(sample, corner) / REACH)
    return share === 0
      ? sample
      : { ...sample, x: sample.x + inwards.x * share, y: sample.y + inwards.y * share, weight: 0.01 }
  })

describe('findCorners', () => {
  test('puts the corner back where both sides aim', () => {
    const corner = at(40, 10)
    const samples = cutCorner(measured([at(10, 10), corner, at(40, 50)]), corner, at(-0.6, 0.6))
    const corners = findCorners(samples, false)
    expect(corners).toHaveLength(1)
    expect(distance(corners[0].point, corner)).toBeLessThan(0.05)
    expect(distance(samples[corners[0].index], corner)).toBeLessThan(2)
  })

  test('finds every corner of a closed square, also the one at the seam', () => {
    const square = measured([at(10, 10), at(50, 10), at(50, 50), at(10, 50), at(10, 10)]).slice(0, -1)
    const corners = findCorners(square, true)
    expect(corners.map(({ index }) => index)).toEqual([0, 40, 80, 120])
  })

  test('finds a blunt corner between a straight side and a curved one', () => {
    const bend = Array.from({ length: 41 }, (_, i) => {
      const angle = (Math.PI * (i - 40)) / 140
      return at(100 - 40 * Math.cos(angle), 50 + 40 * Math.sin(angle))
    })
    const samples = measured([...bend, at(90, 70)])
    const corners = findCorners(samples, false)
    expect(corners).toHaveLength(1)
    expect(distance(corners[0].point, at(60, 50))).toBeLessThan(1)
  })

  test('sees no corner in a tight curve', () => {
    const arc = circle(at(0, 0), 3 * REACH, 56)
    expect(findCorners(measured([...arc, arc[0]]).slice(0, -1), true)).toEqual([])
  })

  test('sees no corner in a slight bend', () => {
    expect(findCorners(measured([at(0, 0), at(40, 0), at(80, 14)]), false)).toEqual([])
  })

  test('copes with lines too short to judge', () => {
    expect(findCorners(measured([at(0, 0), at(2, 0), at(2, 2)]), false)).toEqual([])
    expect(findCorners([], true)).toEqual([])
  })
})
