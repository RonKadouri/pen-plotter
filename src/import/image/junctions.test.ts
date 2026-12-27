import { describe, expect, test } from 'vitest'
import type { Point } from '../../core/types'
import { skeletonGraph } from './graph'
import type { MeasuredBranch, Strand } from './junctions'
import { placeJunctions } from './junctions'
import { centerSamples } from './probe'
import { prune } from './prune'
import type { PaintedLine } from './test-pictures'
import { at, circle, distance, distanceToPaths, inkOf, paintedPaths, samplesAlong } from './test-pictures'
import { thin } from './thin'

function strandsOf(lines: readonly PaintedLine[]): readonly Strand[] {
  const ink = inkOf(lines, 120)
  const { branches } = prune(skeletonGraph(thin(ink), ink.stride), ink)
  const measured = branches.map((branch) => ({ ...branch, samples: centerSamples(branch.cells, false, ink) }))
  return placeJunctions(measured, ink)
}

/** The different points where lines meet. */
const placesOf = (strands: readonly Strand[]): readonly Point[] => {
  const points = strands.flatMap(({ start, end }) => [start, end]).flatMap((anchor) => anchor?.point ?? [])
  return points.filter((point, i) => points.findIndex(({ x, y }) => x === point.x && y === point.y) === i)
}

const CENTER = at(60.4, 59.7)

/** Ink all over, for lines that are made up and not painted. */
const SOLID = inkOf([{ points: [CENTER], radius: 100 }], 120)

/** A made-up line of half-width 8 between two numbered junctions. */
function branch(from: number, to: number, path: readonly Point[], weight: number = 1): MeasuredBranch {
  return { from, to, cells: [], samples: samplesAlong(path, 8).map((sample) => ({ ...sample, weight })) }
}

const toRadians = (degrees: number): number => (degrees * Math.PI) / 180

const spoke = (degrees: number, length: number): Point =>
  at(CENTER.x + length * Math.cos(toRadians(degrees)), CENTER.y + length * Math.sin(toRadians(degrees)))

const through = (degrees: number): readonly Point[] => [spoke(degrees + 180, 50), spoke(degrees, 50)]

/** Tip of an upside-down V. */
const TIP = spoke(-90, 45)

/** A point beyond the page, straight down from another and turned by an angle. */
const below = ({ x, y }: Point, degrees: number): Point =>
  at(x + 100 * Math.sin(toRadians(degrees)), y + 100 * Math.cos(toRadians(degrees)))

describe('placeJunctions', () => {
  test.each([90, 60, 45, 30, 20])('gives lines crossing at %i degrees one junction, on both of them', (angle) => {
    const lines = [
      { points: through(5), radius: 4 },
      { points: through(5 + angle), radius: 4 },
    ]
    const strands = strandsOf(lines)
    const places = placesOf(strands)
    expect(strands).toHaveLength(4)
    expect(places).toHaveLength(1)
    for (const path of paintedPaths(lines)) expect(distanceToPaths(places[0], [path])).toBeLessThan(0.15)
  })

  test('undoes the dip that thinning gives the bar of a T', () => {
    const places = placesOf(
      strandsOf([
        { points: [at(15, 40), at(105, 40)], radius: 5 },
        { points: [at(60, 40), at(60, 105)], radius: 5 },
      ]),
    )
    expect(places).toHaveLength(1)
    expect(distance(places[0], at(60, 40))).toBeLessThan(0.1)
  })

  test.each([20, 25, 32])('finds the exact corner of a line that turns by %i degrees where another ends', (turn) => {
    const [place, ...others] = placesOf(
      strandsOf([0, 105, 180 + turn].map((degrees) => ({ points: [CENTER, spoke(degrees, 50)], radius: 5 }))),
    )
    expect(others).toEqual([])
    expect(distance(place, CENTER)).toBeLessThan(0.5)
  })

  test('keeps the two junctions of an H apart', () => {
    const strands = strandsOf([
      { points: [at(45, 10), at(45, 110)], radius: 3 },
      { points: [at(65, 10), at(65, 110)], radius: 3 },
      { points: [at(45, 60), at(65, 60)], radius: 3 },
    ])
    expect(strands).toHaveLength(5)
    expect(placesOf(strands)).toHaveLength(2)
  })

  test('has no junction for a single line', () => {
    const [strand, ...others] = strandsOf([{ points: through(20), radius: 3 }])
    expect(others).toEqual([])
    expect(strand.start).toBeNull()
    expect(strand.end).toBeNull()
  })

  test('keeps a small ring round where spokes leave it', () => {
    const lines = [
      { points: circle(CENTER, 15), radius: 2.5, closed: true },
      ...[0, 72, 144, 216, 288].map((angle) => ({ points: [spoke(angle, 15), spoke(angle, 45)], radius: 2.5 })),
    ]
    const places = placesOf(strandsOf(lines))
    expect(places).toHaveLength(5)
    for (const place of places) expect(Math.abs(distance(place, CENTER) - 15)).toBeLessThan(0.3)
  })

  test('tells a line where it carries on beyond the junction', () => {
    const strands = strandsOf([
      { points: through(0), radius: 3 },
      { points: through(90), radius: 3 },
    ])
    for (const { samples, start, end } of strands) {
      const anchor = start ?? end
      const own = start ? samples[samples.length - 1] : samples[0]
      const beyond = anchor?.beyond ?? []
      expect(distance(beyond[beyond.length - 1], own)).toBeGreaterThan(90)
    }
  })

  test.each([
    [6, 4],
    [8, 1.5],
    [15, 3],
    [30, 2],
    [30, 6],
    [45, 4],
    [55, 4],
  ])('takes the stem off a V of %i degrees (half-width %f) and puts its tip back', (angle, radius) => {
    const strands = strandsOf([{ points: [below(TIP, -angle / 2), TIP, below(TIP, angle / 2)], radius }])
    expect(strands.length).toBeLessThanOrEqual(2)
    for (const place of placesOf(strands)) expect(distance(place, TIP)).toBeLessThan(0.6)
  })

  test.each([
    [20, 2, 3],
    [40, 4, 2],
    [40, 5, 2.5],
    [60, 5, 1.2],
    [60, 3, 1.5],
  ])('leaves no stub on the tip of a V turned by %i degrees with half-widths %f and %f', (turn, left, right) => {
    const strands = strandsOf([
      { points: [below(TIP, turn - 60), TIP], radius: left },
      { points: [TIP, below(TIP, turn)], radius: right },
    ])
    expect(strands.length).toBeLessThanOrEqual(2)
    for (const place of placesOf(strands)) expect(distance(place, TIP)).toBeLessThan(1)
  })

  test('keeps a side line that is hardly longer than it is wide', () => {
    const strands = strandsOf([
      { points: [at(20, 40), at(76, 40)], radius: 9 },
      { points: [at(60, 40), at(60, 105)], radius: 9 },
    ])
    expect(strands).toHaveLength(3)
  })

  test('does not take a line that winds around a gap for the stem of a V', () => {
    const [fork, tip] = [at(60, 40), at(60, 15)]
    const side = (degrees: number): readonly Point[] => {
      const [near, far] = [35, 85].map((length) =>
        at(tip.x + length * Math.sin(toRadians(degrees)), tip.y + length * Math.cos(toRadians(degrees))),
      )
      return [fork, near, far]
    }
    const ring = inkOf([{ points: circle(at(60, 28), 14), radius: 8, closed: true }], 120)
    const sides = [branch(0, 1, side(-10)), branch(0, 2, side(10))]
    expect(placeJunctions([...sides, branch(0, 3, [fork, tip])], SOLID)).toHaveLength(2)
    expect(placeJunctions([...sides, branch(0, 3, [fork, at(72, 34), at(72, 22), tip])], ring)).toHaveLength(3)
  })

  test('follows a needle on the tip of a V only as far as it is about as wide as the lines', () => {
    const tip = spoke(-90, 40)
    const strands = strandsOf([
      { points: [spoke(100, 55), tip, spoke(80, 55)], radius: 4 },
      { points: [tip, spoke(-90, 52)], radius: 1 },
    ])
    expect(strands).toHaveLength(2)
    const [place] = placesOf(strands)
    expect(Math.abs(place.x - tip.x)).toBeLessThan(0.75)
    expect(distance(place, tip)).toBeLessThan(4)
  })

  test('does not take a long row of close junctions for one', () => {
    const row = Array.from({ length: 12 }, (_, i) => at(32 + 5 * i, 50))
    const strands = placeJunctions(
      row.flatMap((place, i) => [
        ...(i > 0 ? [branch(i - 1, i, [row[i - 1], place])] : []),
        branch(i, 100 + i, [place, at(place.x, 10)]),
        branch(i, 200 + i, [place, at(place.x, 90)]),
      ]),
      SOLID,
    )
    for (const { samples, start } of strands) expect(distance(start?.point ?? samples[0], samples[0])).toBeLessThan(12)
  })

  describe('with several ways between two junctions', () => {
    const [left, right] = [at(50, 50), at(70, 50)]
    /** Four lines that aim at the lowest point of the long way round. */
    const lines = [
      branch(0, 2, [left, at(20, 14)]),
      branch(0, 3, [left, at(14, 20)]),
      branch(1, 4, [right, at(100, 14)]),
      branch(1, 5, [right, at(106, 20)]),
    ]
    const wayRound = branch(0, 1, [left, at(54, 57), at(60, 60), at(66, 57), right])
    /** So deep in the ink that it shows no direction of its own. */
    const wayStraight = branch(0, 1, [left, right], 0.01)

    test('takes the only way for the blur of one crossing', () => {
      const strands = placeJunctions([...lines, wayRound], SOLID)
      expect(strands).toHaveLength(4)
      expect(placesOf(strands)).toHaveLength(1)
    })

    test('does not move a crossing to where there is no ink', () => {
      const ink = inkOf([{ points: [at(60, 20)], radius: 36 }], 120)
      const strands = placeJunctions([...lines, wayRound], ink)
      expect(strands).toHaveLength(5)
      expect(placesOf(strands)).toHaveLength(2)
    })

    test('does not take the longer of two for blur', () => {
      const strands = placeJunctions([...lines, wayRound, wayStraight], SOLID)
      expect(strands).toHaveLength(6)
      expect(placesOf(strands)).toHaveLength(2)
    })
  })

  test('does not take the arch of an h for the stem of a V', () => {
    const lines = [
      { points: [at(40, 20), at(40, 90)], radius: 2 },
      { points: [at(40, 55), at(55, 45), at(65, 55), at(65, 90)], radius: 2 },
    ]
    const strands = strandsOf(lines)
    expect(strands).toHaveLength(3)
    expect(distanceToPaths(placesOf(strands)[0], paintedPaths(lines))).toBeLessThan(0.3)
  })

  test('keeps the stem of a Y', () => {
    const strands = strandsOf([
      { points: [CENTER, spoke(-105, 45)], radius: 3 },
      { points: [CENTER, spoke(-75, 45)], radius: 3 },
      { points: [CENTER, spoke(90, 30)], radius: 3 },
    ])
    expect(strands).toHaveLength(3)
  })
})
