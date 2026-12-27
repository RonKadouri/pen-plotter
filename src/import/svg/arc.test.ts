import { describe, expect, test } from 'vitest'
import type { Point, Segment } from '../../core/types'
import type { Arc } from './arc'
import { arcSegments } from './arc'

const CIRCLE: Arc = { rx: 10, ry: 10, rotation: 0, isLarge: false, isClockwise: true }
const RIGHT: Point = { x: 10, y: 0 }
const BOTTOM: Point = { x: 0, y: 10 }

const SAMPLES = [0.1, 0.25, 0.5, 0.75, 0.9]

/** Points along the curve, the joints between segments included. */
function trace(from: Point, segments: readonly Segment[]): readonly Point[] {
  const starts = [from, ...segments.map(({ to }) => to)]
  return segments.flatMap((segment, index) => {
    if (segment.kind === 'line') return [segment.to]
    const start = starts[index]
    const at = (t: number, axis: 'x' | 'y'): number =>
      (1 - t) ** 3 * start[axis] +
      3 * (1 - t) ** 2 * t * segment.c1[axis] +
      3 * (1 - t) * t ** 2 * segment.c2[axis] +
      t ** 3 * segment.to[axis]
    return [...SAMPLES.map((t) => ({ x: at(t, 'x'), y: at(t, 'y') })), segment.to]
  })
}

const worstRadiusError = (from: Point, segments: readonly Segment[], center: Point, radius: number): number =>
  Math.max(...trace(from, segments).map(({ x, y }) => Math.abs(Math.hypot(x - center.x, y - center.y) - radius)))

describe('arcSegments', () => {
  test('follows a quarter circle within a hundred-thousandth of its radius', () => {
    const segments = arcSegments(RIGHT, CIRCLE, BOTTOM)
    expect(segments).toHaveLength(2)
    expect(worstRadiusError(RIGHT, segments, { x: 0, y: 0 }, 10)).toBeLessThan(10 * 1e-5)
    expect(segments.at(-1)?.to).toEqual(BOTTOM)
  })

  test.each([
    [false, true, { x: 0, y: 0 }, 2],
    [false, false, { x: 10, y: 10 }, 2],
    [true, true, { x: 10, y: 10 }, 6],
    [true, false, { x: 0, y: 0 }, 6],
  ])('picks the right one of the four arcs for large %s and clockwise %s', (isLarge, isClockwise, center, count) => {
    const segments = arcSegments(RIGHT, { ...CIRCLE, isLarge, isClockwise }, BOTTOM)
    expect(segments).toHaveLength(count)
    expect(worstRadiusError(RIGHT, segments, center, 10)).toBeLessThan(10 * 1e-5)
  })

  test('goes clockwise on screen, over the top from left to right', () => {
    const segments = arcSegments({ x: -10, y: 0 }, CIRCLE, RIGHT)
    expect(segments).toHaveLength(4)
    expect(Math.min(...trace({ x: -10, y: 0 }, segments).map(({ y }) => y))).toBeCloseTo(-10, 9)
  })

  test('stays on a turned ellipse', () => {
    const turn = Math.PI / 6
    const onEllipse = (angle: number): Point => ({
      x: 5 + 30 * Math.cos(angle) * Math.cos(turn) - 10 * Math.sin(angle) * Math.sin(turn),
      y: 7 + 30 * Math.cos(angle) * Math.sin(turn) + 10 * Math.sin(angle) * Math.cos(turn),
    })
    const from = onEllipse(0.3)
    const arc: Arc = { rx: 30, ry: 10, rotation: 30, isLarge: true, isClockwise: true }
    const errors = trace(from, arcSegments(from, arc, onEllipse(4))).map(({ x, y }) => {
      const across = ((x - 5) * Math.cos(turn) + (y - 7) * Math.sin(turn)) / 30
      const down = ((y - 7) * Math.cos(turn) - (x - 5) * Math.sin(turn)) / 10
      return Math.abs(Math.hypot(across, down) - 1)
    })
    expect(Math.max(...errors)).toBeLessThan(1e-5)
  })

  test('enlarges radii that are too small to reach', () => {
    const segments = arcSegments({ x: -20, y: 0 }, { ...CIRCLE, rx: 1, ry: 1 }, { x: 20, y: 0 })
    expect(worstRadiusError({ x: -20, y: 0 }, segments, { x: 0, y: 0 }, 20)).toBeLessThan(20 * 1e-5)
  })

  test('ignores the sign of a radius', () => {
    expect(arcSegments(RIGHT, { ...CIRCLE, rx: -10, ry: -10 }, BOTTOM)).toEqual(arcSegments(RIGHT, CIRCLE, BOTTOM))
  })

  test('is a straight line when a radius is zero', () => {
    expect(arcSegments(RIGHT, { ...CIRCLE, ry: 0 }, BOTTOM)).toEqual([{ kind: 'line', to: BOTTOM }])
  })

  test('is nothing when it ends where it starts', () => {
    expect(arcSegments(RIGHT, CIRCLE, RIGHT)).toEqual([])
  })

  test('is a straight line when the radius is so large that no bend is left', () => {
    expect(arcSegments(RIGHT, { ...CIRCLE, rx: 1e12, ry: 1e12 }, BOTTOM)).toEqual([{ kind: 'line', to: BOTTOM }])
  })

  test('stays precise with a radius of ten kilometres', () => {
    const radius = 1e7
    const from = { x: -50, y: 0 }
    const segments = arcSegments(from, { ...CIRCLE, rx: radius, ry: radius }, { x: 50, y: 0 })
    const rise = Math.max(...trace(from, segments).map(({ y }) => Math.abs(y)))
    expect(rise).toBeCloseTo(50 ** 2 / (2 * radius), 6)
  })
})
