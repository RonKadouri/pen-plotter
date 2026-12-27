import { describe, expect, test } from 'vitest'
import { skeletonGraph } from './graph'
import { centerSamples, distanceToEdge, isInkBetween, keepOnInk, penStop } from './probe'
import { at, distance, distanceToPaths, inkOf, paintedPaths } from './test-pictures'
import { thin } from './thin'

describe('distanceToEdge', () => {
  const ink = inkOf([{ points: [at(10, 40.3), at(90, 40.3)], radius: 3.4 }])

  test('measures to a fraction of a pixel', () => {
    expect(Math.abs(distanceToEdge(ink, at(50, 40), at(0, -1), 10) - 3.1)).toBeLessThan(0.1)
    expect(Math.abs(distanceToEdge(ink, at(50, 40), at(0, 1), 10) - 3.7)).toBeLessThan(0.1)
  })

  test('is infinite when there is no edge within reach', () => {
    expect(distanceToEdge(ink, at(50, 40), at(1, 0), 10)).toBe(Infinity)
  })

  test('ends at the border of the picture', () => {
    const solid = inkOf([{ points: [at(50, 50)], radius: 90 }])
    expect(distanceToEdge(solid, at(97.5, 50.5), at(1, 0), 10)).toBeCloseTo(2.5, 6)
    expect(distanceToEdge(solid, at(50.5, 97.5), at(0, 1), 10)).toBeCloseTo(2.5, 6)
    expect(distanceToEdge(solid, at(2.5, 50.5), at(-1, 0), 10)).toBeCloseTo(2.5, 6)
  })
})

describe('isInkBetween', () => {
  const ink = inkOf([{ points: [at(20, 20), at(20, 80), at(80, 80)], radius: 5 }])

  test('is true along a line and false across the paper beside it', () => {
    expect(isInkBetween(at(20, 25), at(20, 75), ink)).toBe(true)
    expect(isInkBetween(at(20, 25), at(75, 80), ink)).toBe(false)
  })

  test('is false when only the far point lies on paper', () => {
    expect(isInkBetween(at(20, 50), at(26, 50), ink)).toBe(false)
  })

  test('is true for a point and itself', () => {
    expect(isInkBetween(at(20, 50), at(20, 50), ink)).toBe(true)
  })
})

describe('keepOnInk', () => {
  const radius = 5
  const home = at(50, 30)
  const twoBars = inkOf([30, 50].map((y) => ({ points: [at(20, y), at(80, y)], radius })))

  test('leaves a point in the middle of the ink where it is', () => {
    expect(keepOnInk(at(70, 30), home, radius, twoBars)).toEqual(at(70, 30))
  })

  test('brings a point back from the paper, but no farther than necessary', () => {
    const moved = keepOnInk(at(50, 20), home, radius, twoBars)
    expect(moved.y).toBeGreaterThan(26)
    expect(moved.y).toBeLessThan(30)
  })

  test('does not take ink on the far side of a gap for good', () => {
    expect(keepOnInk(at(50, 50), home, radius, twoBars).y).toBeLessThan(32)
  })
})

describe('penStop', () => {
  const radius = 5
  const upwards = Array.from({ length: 9 }, (_, i) => at(60, 50 - i))

  test('is half a line width before the end of the ink', () => {
    const ink = inkOf([{ points: [at(60, 90), at(60, 36)], radius }])
    const { point, ahead } = penStop(upwards, radius, ink)
    expect(distance(point, at(60, 36))).toBeLessThan(0.15)
    expect(ahead).toBeCloseTo(distance(point, at(60, 42)), 6)
  })

  test('is not misled by another line beside a short stub', () => {
    const ink = inkOf([
      { points: [at(60, 90), at(60, 36)], radius },
      { points: [at(60, 52), at(95, 42)], radius },
    ])
    expect(distance(penStop(upwards, radius, ink).point, at(60, 36))).toBeLessThan(0.15)
  })

  test('is the end of the line when the ink goes on and on', () => {
    const ink = inkOf([{ points: [at(60, 90), at(60, 5)], radius }])
    expect(penStop(upwards, radius, ink)).toEqual({ point: at(60, 42), ahead: 0 })
  })
})

describe('centerSamples', () => {
  test.each([1.5, 2, 3, 7, 20])('finds the middle of a slanted line %f pixels wide', (width) => {
    const line = { points: [at(12, 31.2), at(88, 57.7)], radius: width / 2 }
    const ink = inkOf([line])
    const [branch] = skeletonGraph(thin(ink), ink.stride).branches
    const samples = centerSamples(branch.cells, false, ink).slice(2, -2)
    expect(samples.length).toBeGreaterThan(60)
    expect(samples.every(({ weight }) => weight === 1)).toBe(true)
    const misses = samples.map((sample) => distanceToPaths(sample, paintedPaths([line])))
    expect(Math.max(...misses)).toBeLessThan(0.1)
  })

  test('does not trust the place where another line joins', () => {
    const ink = inkOf([
      { points: [at(10, 50), at(90, 50)], radius: 3 },
      { points: [at(50, 50), at(50, 90)], radius: 3 },
    ])
    const row = 51 * ink.stride
    const cells = Array.from({ length: 41 }, (_, i) => row + 31 + i)
    const samples = centerSamples(cells, false, ink)
    expect(samples[20].weight).toBeLessThan(0.1)
    expect(samples[2].weight).toBe(1)
  })
})
