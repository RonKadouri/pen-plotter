import { describe, expect, test } from 'vitest'
import type { Point } from '../../core/types'
import type { Anchor } from './junctions'
import type { Sample } from './probe'
import { settleLine, settleLoop } from './settle'
import {
  at,
  circle,
  distance,
  distanceToPaths,
  inkOf,
  largestGap,
  noiseSource,
  paintedPaths,
  samplesAlong,
} from './test-pictures'
import type { PaintedLine } from './test-pictures'

const REACH = 3

const measured = (path: readonly Point[]): readonly Sample[] => samplesAlong(path, REACH)

const shifted = (sample: Sample, x: number, y: number): Sample => ({ ...sample, x: sample.x + x, y: sample.y + y })

/** Moves the samples around a point aside, the way thinning does close to a junction or corner. */
const blurAround = (samples: readonly Sample[], center: Point, x: number, y: number): readonly Sample[] =>
  samples.map((sample) => (distance(sample, center) > REACH ? sample : { ...shifted(sample, x, y), weight: 0.01 }))

const pinnedTo = (point: Point): Anchor => ({ point, beyond: [] })

const headingOf = (from: Point, to: Point): number => (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI

/** Angle between two directions in degrees, 0 to 180. */
const turnBetween = (a: number, b: number): number => 180 - Math.abs((Math.abs(a - b) % 360) - 180)

describe('settleLine', () => {
  const straight: PaintedLine = { points: [at(20, 50.3), at(80, 50.3)], radius: REACH }
  const ink = inkOf([straight])

  test('starts and ends exactly at the points it is pinned to', () => {
    const [start, end] = [at(19.7, 50.6), at(80.4, 49.8)]
    const line = settleLine({ samples: measured(straight.points), start: pinnedTo(start), end: pinnedTo(end) }, ink)
    expect(line[0]).toEqual(start)
    expect(line[line.length - 1]).toEqual(end)
    expect(largestGap([line], paintedPaths([straight]))).toBeLessThan(0.65)
  })

  test.each([
    ['short of', 24, 77],
    ['beyond', 18, 82],
  ])('stops where the pen did when thinning ended %s that', (_, from, to) => {
    const line = settleLine({ samples: measured([at(from, 50.3), at(to, 50.3)]), start: null, end: null }, ink)
    expect(distance(line[0], at(20, 50.3))).toBeLessThan(0.15)
    expect(distance(line[line.length - 1], at(80, 50.3))).toBeLessThan(0.15)
  })

  test('passes through a junction without a kink', () => {
    const arc = circle(at(50, 90), 50, 360).slice(200, 341)
    const junction = arc[70]
    const halves = [arc.slice(0, 71).toReversed(), arc.slice(70)]
    const [left, right] = halves.map((half) => blurAround(measured(half), junction, 0.4, 1.5))
    const page = inkOf([{ points: arc, radius: REACH }])
    const settled = [
      settleLine({ samples: left, start: { point: junction, beyond: right }, end: null }, page),
      settleLine({ samples: right, start: { point: junction, beyond: left }, end: null }, page),
    ]
    const [toLeft, toRight] = settled.map(([first, second]) => headingOf(first, second))
    expect(turnBetween(toLeft, toRight + 180)).toBeLessThan(7)
    expect(largestGap(settled, [arc])).toBeLessThan(0.25)
  })

  test('puts back a corner that thinning has cut', () => {
    const corner = at(70, 20)
    const bent = { points: [at(20, 20), corner, at(70, 80)], radius: REACH }
    const samples = blurAround(measured(bent.points), corner, -0.8, 0.8)
    const line = settleLine({ samples, start: null, end: null }, inkOf([bent]))
    expect(distanceToPaths(corner, [line])).toBeLessThan(0.1)
    expect(largestGap([line], paintedPaths([bent]))).toBeLessThan(0.2)
  })

  test('stays well on the ink of a bent solid area, where no two edges show the middle', () => {
    const bent = { points: [at(20, 20), at(20, 80), at(80, 80)], radius: 14 }
    const guessed = samplesAlong(bent.points, bent.radius).map((sample) => ({ ...sample, weight: 0.01 }))
    const line = settleLine({ samples: guessed, start: null, end: null }, inkOf([bent]))
    expect(largestGap([line], paintedPaths([bent]))).toBeLessThan(0.7 * bent.radius)
    expect(largestGap(paintedPaths([bent]), [line])).toBeLessThan(0.7 * bent.radius)
  })

  test('leads around a hole in a solid area and back to the junction where it started', () => {
    const [center, radius] = [at(50, 50), 10]
    const ring = circle(center, 15, 94)
    const loop = [...ring, ring[0]]
    const guessed = samplesAlong(loop, radius).map((sample) => ({ ...sample, weight: 0.01 }))
    const strand = { samples: guessed, start: pinnedTo(ring[0]), end: pinnedTo(ring[0]) }
    const line = settleLine(strand, inkOf([{ points: ring, radius, closed: true }]))
    expect(largestGap([loop], [line])).toBeLessThan(0.3 * radius)
  })

  test('goes around the paper between its junction and its clean part', () => {
    const [junction, corner, end] = [at(20, 60), at(20, 80), at(80, 80)]
    const samples = measured([corner, end]).map((sample, i) => (i < 8 ? { ...sample, weight: 0.01 } : sample))
    const ink = inkOf([{ points: [at(20, 20), corner, end], radius: REACH }])
    const line = settleLine({ samples, start: pinnedTo(junction), end: null }, ink)
    expect(line[0]).toEqual(junction)
    expect(largestGap([line], [[junction, corner, end]])).toBeLessThan(REACH)
  })

  test('stays calm everywhere else when it has to squeeze around one tight spot', () => {
    const [junction, corner, end] = [at(20, 60), at(20, 80), at(95, 80)]
    const noise = noiseSource(4)
    const samples = measured([corner, end]).map((sample, i) => {
      return i < 8 ? { ...sample, weight: 0.01 } : shifted(sample, 0, 0.8 * noise())
    })
    const ink = inkOf([{ points: [at(20, 20), corner, end], radius: REACH }])
    const line = settleLine({ samples, start: pinnedTo(junction), end: null }, ink)
    const farOff = line.filter(({ x }) => x > 45)
    expect(Math.max(...farOff.map(({ y }) => Math.abs(y - 80)))).toBeLessThan(0.4)
    const headings = farOff.slice(1).map((point, i) => headingOf(farOff[i], point))
    expect(Math.max(...headings.map(Math.abs))).toBeLessThan(6)
  })

  test('copes with a line of only two samples', () => {
    const samples = measured([at(50, 50.3), at(51, 50.3)])
    const [start, end] = [at(49, 50), at(51, 51)]
    expect(settleLine({ samples, start: pinnedTo(start), end: pinnedTo(end) }, ink)).toEqual([start, end])
    const [first, last] = settleLine({ samples, start: pinnedTo(start), end: null }, ink)
    expect(first).toEqual(start)
    expect(distance(last, samples[1])).toBeLessThan(0.05)
  })
})

describe('settleLoop', () => {
  test('calms a shaky circle without a visible seam', () => {
    const [center, noise] = [at(50, 50), noiseSource(3)]
    const shaky = measured(circle(center, 25, 157)).map((sample) => shifted(sample, 0.4 * noise(), 0.4 * noise()))
    const loop = settleLoop(shaky, inkOf([{ points: circle(center, 25), radius: REACH, closed: true }]))
    for (const point of loop) expect(Math.abs(distance(point, center) - 25)).toBeLessThan(0.35)

    const headings = loop.map((point, i) => headingOf(point, loop[(i + 1) % loop.length]))
    const turns = headings.map((heading, i) => turnBetween(heading, headings[(i + 1) % headings.length]))
    expect(Math.max(...turns)).toBeLessThan(20)
  })

  test('does not shrink a ring that is hardly wider than its line', () => {
    const [center, radius] = [at(50, 50), 13]
    const ring = { points: circle(center, 14), radius, closed: true }
    const samples = samplesAlong([...ring.points, ring.points[0]], radius).slice(0, -1)
    const loop = settleLoop(samples, inkOf([ring]))
    for (const point of loop) expect(Math.abs(distance(point, center) - 14)).toBeLessThan(0.4)
  })

  test.each([0, 25])('gives a square its four corners back, wherever the line starts (sample %i)', (first) => {
    const corners = [at(20, 20), at(80, 20), at(80, 80), at(20, 80)]
    const square = measured([...corners, corners[0]]).slice(0, -1)
    const samples = [...square.slice(first), ...square.slice(0, first)]
    const loop = settleLoop(samples, inkOf([{ points: corners, radius: REACH, closed: true }]))
    expect(loop).toHaveLength(4)
    for (const corner of corners) expect(Math.min(...loop.map((point) => distance(point, corner)))).toBeLessThan(0.05)
  })
})
