import type { Point, SubPath } from '../core/types'
import { roundedLoop, roundedPath, scalePath } from './paths'

/**
 * Letters as single lines for the upright nib. Hebrew script is traditionally heavy
 * across and light down, which is exactly what this nib does; the Latin letters follow suit.
 */

/** Letters are this tall, nib included. Ascenders and descenders reach past it. */
export const LETTER_HEIGHT = 10
export const LETTER_NIB = 2.2

const BASE = LETTER_HEIGHT - LETTER_NIB
const MIDDLE = BASE / 2
const CURVE = 2.6
const GAP = 2.1
const ASCENDER = -4.6
const DESCENDER = BASE + 4.4

interface Letter {
  readonly width: number
  readonly lines: readonly SubPath[]
}

const curve = (...points: readonly (readonly [number, number])[]): SubPath =>
  roundedPath(points.map(([x, y]): Point => ({ x, y })), CURVE)

const loop = (width: number): SubPath => roundedLoop({ x: 0, y: 0, width, height: BASE, radius: CURVE })

const LETTERS: Readonly<Record<string, Letter>> = {
  ו: { width: 3, lines: [curve([0, 0], [3, 0], [3, BASE])] },
  ט: { width: 8, lines: [curve([0, 0], [0, BASE], [8, BASE], [8, 0], [4.2, 0])] },
  ל: { width: 6.8, lines: [curve([0, ASCENDER], [0, 0], [6.8, 0], [6.8, BASE])] },
  ם: { width: 7.6, lines: [loop(7.6)] },
  פ: { width: 7.4, lines: [curve([4, MIDDLE], [0, MIDDLE], [0, 0], [7.4, 0], [7.4, BASE], [0, BASE])] },
  ר: { width: 6.6, lines: [curve([0, 0], [6.6, 0], [6.6, BASE])] },
  ש: { width: 10, lines: [curve([0, 0], [0, BASE], [10, BASE], [10, 0]), curve([5, 0], [5, BASE])] },
  e: { width: 7, lines: [curve([0, MIDDLE], [7, MIDDLE], [7, 0], [0, 0], [0, BASE], [6.6, BASE])] },
  l: { width: 2.6, lines: [curve([0, ASCENDER], [0, BASE], [2.6, BASE])] },
  o: { width: 7.4, lines: [loop(7.4)] },
  p: { width: 7.4, lines: [loop(7.4), curve([0, CURVE], [0, DESCENDER])] },
  r: { width: 4.2, lines: [curve([0, BASE], [0, 0], [4.2, 0])] },
  t: { width: 4.4, lines: [curve([1.4, ASCENDER + 1], [1.4, BASE], [4.4, BASE]), curve([0, 0], [4.4, 0])] },
}

const HEBREW = /[\u0590-\u05FF]/

export interface Lettering {
  readonly width: number
  readonly top: number
  readonly bottom: number
  readonly lines: readonly SubPath[]
}

/** Sets a word, right to left when it is Hebrew. */
export function setWord(word: string): Lettering {
  const letters = Array.from(word).map((character) => {
    const letter = LETTERS[character]
    if (!letter) throw new Error(`No ribbon letter for "${character}"`)
    return letter
  })
  const inReadingOrder = HEBREW.test(word) ? letters.toReversed() : letters
  const { width, lines } = inReadingOrder.reduce<{ width: number; lines: readonly SubPath[] }>(
    (set, letter) => ({
      width: set.width + letter.width + GAP,
      lines: [...set.lines, ...letter.lines.map((path) => scalePath(path, 1, { x: set.width, y: 0 }))],
    }),
    { width: 0, lines: [] },
  )
  return { width: width - GAP, top: ASCENDER, bottom: DESCENDER + LETTER_NIB, lines }
}
