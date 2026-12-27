import type { Point, SubPath } from '../core/types'
import { LETTER_NIB, setWord } from '../ribbon/letters'
import { circle, line, roundedLoop, roundedPath, roundedPolygon, scalePath } from '../ribbon/paths'

/**
 * The lines behind each template, in millimetres on the sheet, y pointing down.
 * With a nib above 0 every line becomes a ribbon; at 0 it stays a single pen line.
 */
export interface Composition {
  readonly width: number
  readonly height: number
  /** Height of the bold parts. */
  readonly nib: number
  readonly lines: readonly SubPath[]
}

const A6 = { width: 105, height: 148 } as const
const A6_WIDE = { width: 148, height: 105 } as const

const range = (count: number): readonly number[] => Array.from({ length: count }, (_, i) => i)

/** Loops stepping down the sheet, each caught in the next. */
export const loops: Composition = {
  ...A6,
  nib: 7,
  lines: [
    roundedLoop({ x: 10, y: 9, width: 58, height: 44, radius: 14 }),
    roundedLoop({ x: 26, y: 25, width: 69, height: 47, radius: 16 }),
    roundedLoop({ x: 10, y: 41, width: 47, height: 66, radius: 14 }),
    roundedLoop({ x: 26, y: 87, width: 69, height: 46, radius: 16 }),
  ],
}

/** The largest sheet: the whole bed, less the strip the nozzle needs behind it. */
const FULL_BED = { width: 180, height: 164 } as const

/** Loops across the whole bed, every bold band on a row of its own. This is the drawing on the home page. */
export const bigLoops: Composition = {
  ...FULL_BED,
  nib: 10,
  lines: [
    roundedLoop({ x: 20, y: 4, width: 88, height: 49, radius: 16 }),
    roundedLoop({ x: 43, y: 20, width: 92, height: 65.5, radius: 18 }),
    roundedLoop({ x: 66, y: 36.5, width: 94, height: 81.5, radius: 20 }),
    roundedLoop({ x: 20, y: 69, width: 88, height: 65.5, radius: 18 }),
    roundedLoop({ x: 43, y: 102, width: 96, height: 49, radius: 16 }),
  ],
}

const MOON_RADII = [40, 32, 24, 16, 8] as const

/** Circles hanging from one point: the nib turns each into a pair of crescents. */
export const moons: Composition = {
  ...A6,
  nib: 6,
  lines: MOON_RADII.map((radius, i) => circle({ x: 52.5, y: 31 + radius + i * 9.5 }, radius)),
}

const ROWS = 8
const ROW_HEIGHT = 16.5

/** One line from the first corner to the last, never lifted. */
export const oneLine: Composition = {
  ...A6,
  nib: 6,
  lines: [
    roundedPath(
      range(ROWS).flatMap((row): readonly Point[] => {
        const y = 12 + row * ROW_HEIGHT
        const near = { x: 10 + (Math.ceil(row / 2) % 3) * 13, y }
        const far = { x: 95 - (Math.floor(row / 2) % 2) * 13, y }
        return row % 2 === 0 ? [near, far] : [far, near]
      }),
      ROW_HEIGHT / 2,
    ),
  ],
}

const WAVE_WIDTH = 17
const WAVE_COUNT = 5

/** The crests of one wave, left to right. `phase` 0 starts on a crest, 1 in a trough. */
const waveLine = (top: number, height: number, phase: 0 | 1): readonly Point[] =>
  range(WAVE_COUNT).flatMap((i): readonly Point[] => {
    const x = 10 + i * WAVE_WIDTH
    const y = (i + phase) % 2 === 0 ? top : top + height
    return [{ x, y }, { x: x + WAVE_WIDTH, y }]
  })

/** Two waves in opposite step, joined at the ends into one closed line. */
const waveChain = (top: number): SubPath =>
  roundedPolygon([...waveLine(top, 30, 0), ...waveLine(top + 24, 30, 1).toReversed()], WAVE_WIDTH / 2)

export const waves: Composition = { ...A6, nib: 5.5, lines: [waveChain(12), waveChain(43), waveChain(74)] }

const SHALOM_HEIGHT = 38

/** The word shalom, written with the nib Hebrew letters were made for. */
export const shalom: Composition = (() => {
  const word = setWord('שלום')
  const scale = (SHALOM_HEIGHT * LETTER_NIB) / 10 / LETTER_NIB
  const offset = { x: (A6_WIDE.width - word.width * scale) / 2, y: 42 }
  return { ...A6_WIDE, nib: LETTER_NIB * scale, lines: word.lines.map((path) => scalePath(path, scale, offset)) }
})()

const SPACINGS = [0.3, 0.4, 0.5, 0.6, 0.8] as const
const PATCH = { size: 13, pitch: 17, top: 17 } as const

const across = (x: number, y: number, length: number): SubPath => line({ x, y }, { x: x + length, y })
const dot = (at: Point): SubPath => ({ start: at, segments: [], closed: false })

/** Hatching at one spacing, with one to five marks above it to tell the patches apart. */
const spacingPatch = (spacing: number, column: number): readonly SubPath[] => {
  const x = 12 + column * PATCH.pitch
  const marks = range(column + 1).map((i) => line({ x: x + i * 1.5, y: 12 }, { x: x + i * 1.5, y: 14.5 }))
  const lines = range(Math.floor(PATCH.size / spacing) + 1).map((row) => across(x, PATCH.top + row * spacing, PATCH.size))
  return [...marks, ...lines]
}

/** Spacing, dots, corners, circles and long lines: enough to judge speed and pressure on one sheet. */
export const testCard: Composition = {
  ...A6,
  nib: 0,
  lines: [
    ...SPACINGS.flatMap(spacingPatch),
    ...range(9).map((i) => dot({ x: 12 + i * 10.125, y: 38 })),
    roundedLoop({ x: 12, y: 47, width: 38, height: 38, radius: 0 }),
    roundedLoop({ x: 18, y: 53, width: 26, height: 26, radius: 0 }),
    roundedLoop({ x: 24, y: 59, width: 14, height: 14, radius: 0 }),
    ...[19, 13, 7].map((radius) => circle({ x: 74, y: 66 }, radius)),
    ...range(5).map((i) => across(12, 97 + i * 5, 81)),
    makeZigzag(12, 124, 81, 12),
  ],
}

function makeZigzag(x: number, y: number, width: number, height: number): SubPath {
  const teeth = 18
  const points = range(teeth + 1).map((i): Point => ({ x: x + (i * width) / teeth, y: i % 2 === 0 ? y : y + height }))
  return roundedPath(points, 0)
}
