import { describe, expect, test } from 'vitest'
import type { Stroke } from '../core/types'
import { dropSpecks, removeRepeats } from './clean'
import { createDice, dot, inkLength, line, loop, square, strayDistance, timed, wander } from './testkit'

const nothingRemoved = (strokes: readonly Stroke[]) => ({ strokes, duplicates: 0 })

describe('removeRepeats', () => {
  test('removes a line drawn twice, in either direction, and keeps the first', () => {
    const first = line([0, 0], [10, 0], [10, 5])
    const again = line([0, 0], [10, 0], [10, 5])
    const backwards = line([10, 5], [10, 0], [0, 0])
    const result = removeRepeats([first, again, backwards])
    expect(result).toEqual({ strokes: [first], duplicates: 2 })
    expect(result.strokes[0]).toBe(first)
  })

  test('removes a loop that starts at another corner', () => {
    const elsewhere = loop([10, 10], [0, 10], [0, 0], [10, 0])
    expect(removeRepeats([square(0, 0, 10), elsewhere])).toMatchObject({ duplicates: 1 })
  })

  test('keeps dots, except an exact repeat', () => {
    const strokes = [dot(5, 5), dot(5, 5), dot(5.01, 5), dot(80, 5)]
    expect(removeRepeats(strokes)).toEqual({ strokes: [dot(5, 5), dot(5.01, 5), dot(80, 5)], duplicates: 1 })
  })

  test('keeps a dot at the end of a line, whichever comes first', () => {
    // So short a line that the search for repeats does compare it with the dots.
    const strokes = [dot(5.15, 5), line([4.9, 5], [5.15, 5]), dot(4.9, 5)]
    expect(removeRepeats(strokes)).toEqual(nothingRemoved(strokes))
  })

  test('drops a stroke without points or without any length, which is no dot either', () => {
    expect(removeRepeats([line(), loop(), line([5, 5], [5, 5])])).toEqual({ strokes: [], duplicates: 0 })
  })

  test('keeps short lines, which may be pieces of a longer one, and still finds a repeat among them', () => {
    const strokes = Array.from({ length: 50 }, (_, i) => line([5 + i * 0.02, 5], [5.02 + i * 0.02, 5]))
    expect(removeRepeats(strokes)).toEqual(nothingRemoved(strokes))
    expect(removeRepeats([...strokes, line([5.02, 5.001], [5, 5])]).duplicates).toBe(1)
  })

  test('keeps the longer of two lines when the shorter one alone would be too short to see', () => {
    const [speck, longer] = [line([0, 0], [0.19, 0]), line([-0.04, 0], [0.23, 0])]
    expect(removeRepeats([speck, longer])).toEqual({ strokes: [longer], duplicates: 1 })
    expect(removeRepeats([longer, speck])).toEqual({ strokes: [longer], duplicates: 1 })
    expect(removeRepeats([line([50, 0], [59, 0]), speck, longer, speck]).strokes).toEqual([line([50, 0], [59, 0]), longer])
  })

  test('copes with coordinates that are not numbers, though clipping takes those out before', () => {
    const good = line([0, 0], [9, 0])
    const result = removeRepeats([dot(NaN, NaN), line([NaN, 0], [9, 9]), good, dot(NaN, NaN), good])
    expect(result.strokes).toContain(good)
    expect(result).toMatchObject({ duplicates: 1, strokes: { length: 3 } })
  })

  test('keeps close neighbours, such as hatch lines 0.4 mm apart', () => {
    const strokes = Array.from({ length: 300 }, (_, i) => line([0, i * 0.4], [50, i * 0.4]))
    expect(removeRepeats(strokes)).toEqual(nothingRemoved(strokes))
  })

  test('keeps lines that share a box or corners but not their course', () => {
    const strokes = [
      line([0, 0], [10, 10]),
      line([0, 10], [10, 0]),
      square(0, 0, 10),
      loop([0, 0], [10, 0], [0, 10], [10, 10]),
      line([0, 0], [10, 0], [10, 10], [0, 10]),
      line([0, 0], [10, 0], [10, 10]),
      line([0, 0], [0, 10], [10, 10]),
    ]
    expect(removeRepeats(strokes)).toEqual(nothingRemoved(strokes))
  })

  test('keeps the same line for another pen', () => {
    const strokes = [line([0, 0], [10, 0]), { ...line([0, 0], [10, 0]), pen: 1 }, { ...dot(1, 1), pen: 1 }, dot(1, 1)]
    expect(removeRepeats(strokes)).toEqual(nothingRemoved(strokes))
  })

  test('finds a repeat on the other side of any rounding border', () => {
    for (let i = 0; i < 400; i++) {
      const x = i * 0.025
      const strokes = [line([x, 3], [x + 20, 9]), line([x + 0.03, 3.03], [x + 20.03, 8.97])]
      expect(removeRepeats(strokes).duplicates, `at ${x}`).toBe(1)
    }
  })

  test('removes only ink that another line still draws, and leaves no repeat behind', () => {
    const dice = createDice(12)
    const originals = Array.from({ length: 120 }, (): Stroke => ({ points: wander(dice, 10, 1), closed: false, pen: 0 }))
    const shifted = originals.map((stroke): Stroke => {
      const [dx, dy] = [dice.number(-0.06, 0.06), dice.number(-0.06, 0.06)]
      return { ...stroke, points: stroke.points.map(({ x, y }) => ({ x: x + dx, y: y + dy })).toReversed() }
    })
    const { strokes, duplicates } = removeRepeats([...originals, ...shifted])
    expect(strokes.length + duplicates).toBe(240)
    expect(duplicates).toBeGreaterThan(30)

    const kept = new Set(strokes)
    shifted.forEach((stroke, i) => {
      const apart = Math.max(strayDistance(stroke, originals[i], 0.05), strayDistance(originals[i], stroke, 0.05))
      if (!kept.has(stroke)) expect(apart, `stroke ${i} was removed`).toBeLessThanOrEqual(0.05 + 1e-6)
      else expect(apart, `stroke ${i} was kept`).toBeGreaterThan(0.045)
    })
  })

  test('cleans 20,000 lines quickly, repeats and look-alikes included', () => {
    const lines = Array.from({ length: 10_000 }, (_, i) => {
      const [x, y] = [(i % 20) * 9, Math.floor(i / 20) * 0.35]
      return line([x, y], [x + 3, y], [x + 8, y])
    })
    const backwards = lines.map((stroke) => ({ ...stroke, points: stroke.points.toReversed() }))
    const { result, ms } = timed(() => removeRepeats([...lines, ...backwards]))
    expect(ms).toBeLessThan(1500)
    expect(result).toMatchObject({ duplicates: 10_000 })
  })

  test('is not slowed down by thousands of copies of one line', () => {
    const copies = Array.from({ length: 20_000 }, () => line([0, 0], [10, 0], [20, 5]))
    const { result, ms } = timed(() => removeRepeats(copies))
    expect(ms).toBeLessThan(1500)
    expect(result.duplicates).toBe(19_999)
  })
})

describe('dropSpecks', () => {
  test('removes lines shorter than 0.2 mm in total, however many points they have', () => {
    const short = [line([5, 5], [5.19, 5]), line([5, 5], [5.05, 5], [5.05, 5.05], [5, 5.05]), square(1, 1, 0.04)]
    expect(dropSpecks(short)).toEqual({ strokes: [], dropped: 3 })
  })

  test('keeps a line of exactly 0.2 mm, wherever it lies', () => {
    const strokes = Array.from({ length: 50 }, (_, i) => line([i, 7], [i + 0.2, 7]))
    expect(dropSpecks(strokes)).toEqual({ strokes, dropped: 0 })
  })

  test('measures a loop including its way back', () => {
    const strokes = [square(0, 0, 0.06)]
    expect(dropSpecks(strokes)).toEqual({ strokes, dropped: 0 })
  })

  test('keeps an intentional dot', () => {
    expect(dropSpecks([dot(5, 5), line([5, 5], [5.1, 5])])).toEqual({ strokes: [dot(5, 5)], dropped: 1 })
  })

  test('drops a line with a coordinate that is not a number', () => {
    expect(dropSpecks([line([NaN, 0], [9, 9])])).toEqual({ strokes: [], dropped: 1 })
  })

  test('accounts for every stroke and keeps the order', () => {
    const dice = createDice(13)
    const strokes = Array.from({ length: 200 }, () => {
      const points = wander(dice, dice.integer(0, 4), dice.pick([0.03, 2]))
      return { points, closed: false, pen: 0 }
    })
    const result = dropSpecks(strokes)
    expect(result.strokes).toEqual(strokes.filter((stroke) => stroke.points.length === 1 || inkLength(stroke) >= 0.2))
    expect(result.dropped).toBe(strokes.length - result.strokes.length)
  })
})
