import { describe, expect, test } from 'vitest'
import type { Point, Stroke } from '../core/types'
import { orderStrokes } from './order'
import {
  dot,
  hatchLines,
  line,
  loop,
  mixedStrokes,
  randomCurves,
  randomLines,
  seededRandom,
  textStrokes,
} from './sampleStrokes'

/** Written out again here, so a mistake in the module's own measuring cannot hide one in its ordering. */
function measureTravel(strokes: readonly Stroke[], start: Point = { x: 0, y: 0 }): number {
  let pen = start
  let total = 0
  for (const { points, closed } of strokes) {
    total += Math.hypot(points[0].x - pen.x, points[0].y - pen.y)
    pen = closed ? points[0] : points[points.length - 1]
  }
  return total
}

/** The same text for a stroke however it is drawn: in either direction, and a closed one from any point. */
function inkOf({ points, closed, pen }: Stroke): string {
  const corners = points.map(({ x, y }) => `${x},${y}`)
  const starts = closed ? corners.map((_, index) => index) : [0]
  const ways = [corners, corners.toReversed()].flatMap((way) =>
    starts.map((from) => [...way.slice(from), ...way.slice(0, from)].join(' ')),
  )
  return `${closed ? 'closed' : 'open'} pen ${pen}: ${ways.toSorted()[0]}`
}

const inkOfAll = (strokes: readonly Stroke[]): readonly string[] => strokes.map(inkOf).toSorted()

/** Every order one step away: a run of strokes turned round, or a closed stroke started somewhere else. */
function oneStepAway(strokes: readonly Stroke[]): readonly (readonly Stroke[])[] {
  const others: (readonly Stroke[])[] = []
  strokes.forEach((stroke, first) => {
    for (let end = first + 1; end <= strokes.length; end += 1) {
      const run = strokes.slice(first, end).toReversed()
      const turned = run.map((each) => (each.closed ? each : { ...each, points: each.points.toReversed() }))
      others.push([...strokes.slice(0, first), ...turned, ...strokes.slice(end)])
    }
    if (!stroke.closed) return
    stroke.points.forEach((_, from) => {
      const points = [...stroke.points.slice(from), ...stroke.points.slice(0, from)]
      others.push(strokes.with(first, { ...stroke, points }))
    })
  })
  return others
}

function deepFreeze(strokes: readonly Stroke[]): readonly Stroke[] {
  for (const stroke of strokes) {
    stroke.points.forEach(Object.freeze)
    Object.freeze(stroke.points)
    Object.freeze(stroke)
  }
  return Object.freeze(strokes)
}

describe('orderStrokes', () => {
  test('has nothing to do for an empty drawing', () => {
    expect(orderStrokes([])).toEqual([])
  })

  test('goes to the nearest stroke first', () => {
    const [near, middle, far] = [line([10, 0], [20, 0]), line([30, 0], [40, 0]), line([50, 0], [60, 0])]
    expect(orderStrokes([far, near, middle])).toEqual([near, middle, far])
  })

  test('draws a line backwards when its far end is nearer to the pen', () => {
    expect(orderStrokes([line([30, 5], [20, 7], [10, 0])])).toEqual([line([10, 0], [20, 7], [30, 5])])
  })

  test('follows a path through its pieces, whichever way each of them was drawn', () => {
    const pieces = [line([60, 40], [0, 0]), line([50, 0], [20, 50]), line([60, 40], [20, 50])]
    const path = [line([0, 0], [60, 40]), line([60, 40], [20, 50]), line([20, 50], [50, 0])]
    expect(orderStrokes(pieces)).toEqual(path)
  })

  test('sets out from the given starting point', () => {
    // From the corner of the paper, the order they are given in would be the best one.
    const [low, high, far] = [dot(40, 20), dot(40, 90), dot(0, 90)]
    expect(orderStrokes([low, high, far], { x: 90, y: 90 })).toEqual([high, far, low])
  })

  test('starts a closed stroke at the point nearest to the pen and keeps its direction', () => {
    const square = loop([50, 50], [50, 10], [10, 10], [10, 50])
    expect(orderStrokes([square])).toEqual([loop([10, 10], [10, 50], [50, 50], [50, 10])])
  })

  test('starts a closed stroke where it lies best between the strokes around it', () => {
    // The pen arrives nearest to the left corner, but has to go on from the far side.
    const kite = loop([20, 0], [30, 4], [40, 0], [30, -4])
    const before = line([0, 0], [19, 6])
    const after = line([30, 9], [30, 60])
    expect(orderStrokes([before, kite, after])).toEqual([before, loop([30, 4], [40, 0], [30, -4], [20, 0]), after])
  })

  test('makes up for the detour that always choosing the nearest leads to', () => {
    // From 50, nearest first goes to 60 and has to turn back for 35 before the long way to 150.
    const [left, right, far] = [dot(35, 0), dot(60, 0), dot(150, 0)]
    expect(orderStrokes([far, right, left], { x: 50, y: 0 })).toEqual([left, right, far])
  })

  test('returns the order it was given when that is already the shortest', () => {
    const rows = [line([0, 0], [50, 0]), line([50, 1], [0, 1]), line([0, 2], [50, 2])]
    expect(orderStrokes(rows)).toBe(rows)
  })

  test('hands on strokes it does not turn as they came', () => {
    const [first, second] = [line([10, 0], [20, 0]), line([30, 0], [40, 0])]
    const ordered = orderStrokes([second, first])
    expect(ordered[0]).toBe(first)
    expect(ordered[1]).toBe(second)
  })

  test('keeps the pen number of a stroke it turns', () => {
    const [turned] = orderStrokes([{ ...line([20, 0], [10, 0]), pen: 3 }])
    expect(turned).toEqual({ ...line([10, 0], [20, 0]), pen: 3 })
  })

  test('refuses strokes that cannot be drawn instead of losing them', () => {
    expect(() => orderStrokes([dot(1, 1), dot(NaN, 1)])).toThrow(/^Stroke 2 /)
    expect(() => orderStrokes([{ points: [], closed: false, pen: 0 }])).toThrow(/^Stroke 1 /)
    expect(() => orderStrokes([dot(1, 1)], { x: 0, y: NaN })).toThrow(RangeError)
  })
})

describe('orderStrokes on random drawings', () => {
  const seeds = Array.from({ length: 60 }, (_, index) => index + 1)

  test('keeps every stroke exactly once and never travels further than the given order', () => {
    for (const seed of seeds) {
      const random = seededRandom(seed)
      const strokes = mixedStrokes(1 + Math.floor(random() * 120), random)
      const start = { x: random() * 180, y: random() * 164 }
      const ordered = orderStrokes(strokes, start)
      expect(inkOfAll(ordered), `seed ${seed}`).toEqual(inkOfAll(strokes))
      expect(measureTravel(ordered, start), `seed ${seed}`).toBeLessThanOrEqual(measureTravel(strokes, start))
    }
  })

  test('is never longer than an order that is already good', () => {
    for (const seed of seeds) {
      const good = orderStrokes(mixedStrokes(30, seededRandom(seed)))
      expect(measureTravel(orderStrokes(good)), `seed ${seed}`).toBeLessThanOrEqual(measureTravel(good))
    }
  })

  test('cannot be shortened by turning any run of strokes round or starting any closed stroke elsewhere', () => {
    for (const seed of seeds) {
      const ordered = orderStrokes(mixedStrokes(12, seededRandom(seed)))
      const shortest = Math.min(...oneStepAway(ordered).map((other) => measureTravel(other)))
      expect(shortest, `seed ${seed}`).toBeGreaterThan(measureTravel(ordered) - 1e-5)
    }
  })

  test('gives the same order every time and leaves its input alone', () => {
    const strokes = deepFreeze(mixedStrokes(400, seededRandom(7)))
    expect(orderStrokes(strokes)).toEqual(orderStrokes(structuredClone(strokes)))
  })
})

describe('travel saved', () => {
  test.each([
    ['random lines', randomLines(1000, seededRandom(1)), 0.95],
    ['hatching drawn one way', hatchLines(3000, seededRandom(2)), 0.6],
    ['text in reading order', textStrokes(1000, seededRandom(3)), 0.3],
  ])('%s', (_name, strokes, atLeast) => {
    const saved = 1 - measureTravel(orderStrokes(strokes)) / measureTravel(strokes)
    expect(saved).toBeGreaterThan(atLeast)
  })
})

/** Speed is judged by CPU time below. The clock, which other programs can hold up, only has to notice a hang. */
const HANG_TIMEOUT = 60_000

describe('large drawings', { timeout: HANG_TIMEOUT }, () => {
  const secondsToOrder = (strokes: readonly Stroke[]): number => {
    const begin = process.cpuUsage()
    const ordered = orderStrokes(strokes)
    const { user, system } = process.cpuUsage(begin)
    expect(ordered).toHaveLength(strokes.length)
    expect(measureTravel(ordered)).toBeLessThan(measureTravel(strokes))
    return (user + system) / 1e6
  }

  test('orders 5,000 strokes of 20 points in under 1.5 seconds', () => {
    expect(secondsToOrder(randomCurves(5000, 20, seededRandom(1)))).toBeLessThan(1.5)
  })

  test('orders 20,000 hatch lines in under 3 seconds', () => {
    expect(secondsToOrder(hatchLines(20_000, seededRandom(2)))).toBeLessThan(3)
  })

  test('does not slow down when the lines crowd together in one spot', () => {
    const random = seededRandom(3)
    const rays = Array.from({ length: 10_000 }, () => {
      const angle = random() * 2 * Math.PI
      return line([90, 82], [90 + 70 * Math.cos(angle), 82 + 70 * Math.sin(angle)])
    })
    expect(secondsToOrder(rays)).toBeLessThan(3)
  })
})
