import { describe, expect, test } from 'vitest'
import type { Point } from '../../core/types'
import type { Sample } from './probe'
import { relax, relaxClosely } from './spline'
import { at, circle, distance, noiseSource } from './test-pictures'

const WAVELENGTH = 12

const trusted = (points: readonly Point[]): readonly Sample[] => points.map((point) => ({ ...point, weight: 1, reach: 1 }))

const worstMiss = (actual: readonly Point[], expected: readonly Point[]): number =>
  Math.max(...actual.map((point, i) => distance(point, expected[i])))

describe('relax', () => {
  test('leaves a straight line exactly where it is', () => {
    const line = Array.from({ length: 30 }, (_, i) => at(i * 0.8, i * 0.6))
    expect(worstMiss(relax(trusted(line), WAVELENGTH), line)).toBeLessThan(1e-6)
  })

  test('takes the steps out of a staircase', () => {
    const stairs = Array.from({ length: 80 }, (_, i) => at(i, Math.round(i / 5)))
    const relaxed = relax(trusted(stairs), WAVELENGTH).slice(8, -8)
    const misses = relaxed.map(({ x, y }) => Math.abs(y - x / 5))
    expect(Math.max(...misses)).toBeLessThan(0.1)
  })

  test('barely shrinks a curve that is wide compared to the wavelength', () => {
    const arc = circle(at(0, 0), 15, 94)
    const relaxed = relax(trusted(arc), WAVELENGTH)
    expect(worstMiss(relaxed.slice(8, -8), arc.slice(8, -8))).toBeLessThan(0.05)
    expect(worstMiss(relaxed, arc)).toBeLessThan(0.2)
  })

  test('keeps the ends of a jittery line within the jitter', () => {
    const noise = noiseSource(1)
    const line = Array.from({ length: 40 }, (_, i) => at(i, 0.4 * noise()))
    const relaxed = relax(trusted(line), WAVELENGTH)
    expect(Math.abs(relaxed[0].y)).toBeLessThan(0.4)
    expect(Math.abs(relaxed[39].y)).toBeLessThan(0.4)
  })

  test('bridges a stretch without weight smoothly', () => {
    const arc = circle(at(0, 0), 30, 188)
    const gappy = trusted(arc).map((sample, i) => (i > 50 && i < 60 ? { ...at(0, 0), weight: 0, reach: 1 } : sample))
    expect(worstMiss(relax(gappy, WAVELENGTH), arc)).toBeLessThan(0.1)
  })

  test('holds a point with a huge weight', () => {
    const line = trusted(Array.from({ length: 20 }, (_, i) => at(i, 0)))
    const pinned = line.map((sample, i) => (i === 0 ? { ...sample, y: 2, weight: 1e6 } : sample))
    const [first] = relax(pinned, WAVELENGTH)
    expect(distance(first, at(0, 2))).toBeLessThan(1e-3)
  })

  test('returns one or two points as they are', () => {
    const pair = [at(0, 0), at(3, 4)]
    expect(relax(trusted(pair), WAVELENGTH)).toEqual(pair)
    expect(relax(trusted([at(1, 2)]), WAVELENGTH)).toEqual([at(1, 2)])
  })
})

describe('relaxClosely', () => {
  /** Along a wide solid area that bends by a right angle, where nothing but the thinned line is known. */
  const bend = [
    ...Array.from({ length: 40 }, (_, i) => at(i, Math.round(Math.sin(i)) / 2)),
    ...Array.from({ length: 40 }, (_, i) => at(40 + Math.round(Math.sin(i)) / 2, i)),
  ]
  const guessed = bend.map((point) => ({ ...point, weight: 0.01, reach: 8 }))

  test('stays within a quarter of the half-width of every sample', () => {
    expect(worstMiss(relax(guessed, 6 * WAVELENGTH), bend)).toBeGreaterThan(4)
    expect(worstMiss(relaxClosely(guessed, 6 * WAVELENGTH), bend)).toBeLessThanOrEqual(2)
  })

  test('is as calm as ever where it did not stray', () => {
    const far = relaxClosely(guessed, 6 * WAVELENGTH).slice(0, 20)
    const steps = far.slice(1).map((point, i) => point.y - far[i].y)
    expect(Math.max(...steps) - Math.min(...steps)).toBeLessThan(0.15)
  })

  test('is nothing but the calmest line when that is close enough', () => {
    const line = trusted(circle(at(0, 0), 15, 94))
    expect(relaxClosely(line, WAVELENGTH)).toEqual(relax(line, WAVELENGTH))
  })
})
