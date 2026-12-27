import { describe, expect, test } from 'vitest'
import type { Point, Stroke } from '../core/types'
import { createDice, inkLength, line, strayDistance } from './testkit'
import { tidyStrokes } from './tidy'

const CIRCLE = 2 * Math.PI * 5

const onCircle = (share: number): Point => ({ x: 5 * Math.cos(2 * Math.PI * share), y: 5 * Math.sin(2 * Math.PI * share) })

const wholeCircle: Stroke = { points: Array.from({ length: 400 }, (_, i) => onCircle(i / 400)), closed: true, pen: 0 }

/** A circle in pieces of 0.08 mm, as some programs write every curve. */
const circlePieces = (offset = 0): readonly Stroke[] =>
  Array.from({ length: 400 }, (_, i) => ({ points: [onCircle((i + offset) / 400), onCircle((i + 1 + offset) / 400)], closed: false, pen: 0 }))

const piecesOf = (length: number, count: number): readonly Stroke[] =>
  Array.from({ length: count }, (_, i) => line([(i * length) / count, 0], [((i + 1) * length) / count, 0]))

const totalOf = (strokes: readonly Stroke[]): number => strokes.reduce((sum, stroke) => sum + inkLength(stroke), 0)

describe('tidyStrokes', () => {
  test('draws a line that is there whole and in small pieces only once, whichever comes first', () => {
    for (const strokes of [[wholeCircle, ...circlePieces()], [...circlePieces(), wholeCircle], [...circlePieces(0.5), wholeCircle]]) {
      expect(totalOf(tidyStrokes(strokes).strokes)).toBeCloseTo(CIRCLE, 1)
    }
    const straight = line([0, 0], [20, 0])
    for (const strokes of [[straight, ...piecesOf(20, 200)], [...piecesOf(20, 200), straight], [...piecesOf(20, 200).toReversed(), straight]]) {
      expect(totalOf(tidyStrokes(strokes).strokes)).toBeCloseTo(20, 1)
    }
  })

  test('draws a circle that is there twice in pieces only once, wherever it was cut', () => {
    expect(totalOf(tidyStrokes([...circlePieces(), ...circlePieces()]).strokes)).toBeCloseTo(CIRCLE, 1)
    expect(totalOf(tidyStrokes([...circlePieces(), ...circlePieces(0.5)]).strokes)).toBeCloseTo(CIRCLE, 1)
  })

  test('joins small pieces, and counts what is still too short afterwards', () => {
    const { strokes, dropped } = tidyStrokes([...piecesOf(1, 10), line([50, 50], [50.1, 50])])
    expect(strokes).toHaveLength(1)
    expect(inkLength(strokes[0])).toBeCloseTo(1, 9)
    expect(dropped).toBe(1)
  })

  test('leaves no ink out, other than specks', () => {
    const dice = createDice(71)
    for (let round = 0; round < 40; round++) {
      const strokes = Array.from({ length: 60 }, () => {
        const from = dice.point(0, 6)
        const reach = dice.pick([0.08, 0.15, 2])
        return line([from.x, from.y], [from.x + dice.number(-reach, reach), from.y + dice.number(-reach, reach)])
      })
      const tidy = tidyStrokes(strokes).strokes
      strokes
        .filter((stroke) => inkLength(stroke) >= 0.2)
        .forEach((stroke) => expect(Math.min(...tidy.map((other) => strayDistance(stroke, other, 0.05)))).toBeLessThanOrEqual(0.101))
    }
  })
})
