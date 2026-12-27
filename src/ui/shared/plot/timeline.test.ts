import { describe, expect, test } from 'vitest'
import { MOVE_DRAW, MOVE_TRAVEL, MOVE_VERTICAL, type Toolpath } from '../../../core/types'
import { penAt, penLines } from './timeline'

/** Down at (0,0), draw to (10,0) and (10,10), up, over to (20,10), down for a dot, up. */
const MOVES: readonly (readonly [kind: number, x0: number, y0: number, x1: number, y1: number, seconds: number])[] = [
  [MOVE_VERTICAL, 0, 0, 0, 0, 1],
  [MOVE_DRAW, 0, 0, 0, 0, 1],
  [MOVE_DRAW, 0, 0, 10, 0, 2],
  [MOVE_DRAW, 10, 0, 10, 10, 3],
  [MOVE_VERTICAL, 10, 10, 10, 10, 4],
  [MOVE_TRAVEL, 10, 10, 20, 10, 6],
  [MOVE_VERTICAL, 20, 10, 20, 10, 7],
  [MOVE_DRAW, 20, 10, 20, 10, 7],
  [MOVE_VERTICAL, 20, 10, 20, 10, 8],
]

const PATH: Toolpath = {
  count: MOVES.length,
  kinds: Uint8Array.from(MOVES, ([kind]) => kind),
  coords: Float32Array.from(MOVES.flatMap(([, ...rest]) => rest.slice(0, 4))),
  lines: Uint32Array.from(MOVES, (_, i) => i + 1),
  endTimes: Float32Array.from(MOVES, (move) => move[5]),
  stats: { strokes: 2, lifts: 2, drawLength: 20, travelLength: 10, seconds: 8 },
}

const EMPTY: Toolpath = {
  count: 0,
  kinds: new Uint8Array(),
  coords: new Float32Array(),
  lines: new Uint32Array(),
  endTimes: new Float32Array(),
  stats: { strokes: 0, lifts: 0, drawLength: 0, travelLength: 0, seconds: 0 },
}

describe('penLines', () => {
  test('finds each unbroken line of the pen, dots included', () => {
    expect(penLines(PATH)).toEqual([
      { from: 1, to: 4 },
      { from: 7, to: 8 },
    ])
  })

  test('finds none in an empty file', () => {
    expect(penLines(EMPTY)).toEqual([])
  })
})

describe('penAt', () => {
  test('finds the pen in the middle of a move', () => {
    expect(penAt(PATH, 1.5)).toEqual({ move: 2, share: 0.5, x: 5, y: 0 })
    expect(penAt(PATH, 5)).toMatchObject({ move: 5, x: 15, y: 10 })
  })

  test('starts at the first move and ends after the last', () => {
    expect(penAt(PATH, 0)).toMatchObject({ move: 0, share: 0, x: 0, y: 0 })
    expect(penAt(PATH, 8)).toMatchObject({ move: 9, x: 20, y: 10 })
    expect(penAt(PATH, 99)).toMatchObject({ move: 9 })
  })

  test('is nowhere in an empty file', () => {
    expect(penAt(EMPTY, 0)).toBeNull()
  })
})
