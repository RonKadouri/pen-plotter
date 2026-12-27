import type { InkField } from './ink'
import { stepsAround } from './ink'

const PAPER = 0
const INK = 1
/** Ink that is already on the list for the next round. */
const LISTED = 2

const PATTERNS = 256
const NEIGHBOURS = 8
/** Bits of the four straight neighbours: above, right, below and left. */
const STRAIGHT = [0, 2, 4, 6]
const BELOW = 4
const LEFT = 6
const HALF_TURN = 4

/**
 * Which of the 256 possible neighbourhoods allow a cell to go. Bit 0 is the neighbour above, the rest
 * follow clockwise.
 */
type Rule = Uint8Array

/** Guo and Hall (1989), first half: peels ink from the left and from below. The second half does it upside down. */
const FIRST_HALF = ruleFor((pattern) => canPeel(pattern))
const SECOND_HALF = ruleFor((pattern) => canPeel(turned(pattern, HALF_TURN)))
/** A cell whose neighbours touch each other anyway, so the line stays whole without it. Line ends stay. */
const REDUNDANT = ruleFor((pattern) => sidesOf(pattern) === 1 && countBits(pattern) > 1)

/**
 * Peels the ink down to lines one cell wide that keep its shape: every mark stays in one piece and every
 * hole stays open. Only cells on the rim of the ink are looked at, so a thick line costs no more than its area.
 */
export function thin({ stride, values, runs }: InkField): Uint8Array {
  const line = new Uint8Array(values.length)
  for (let i = 0; i < runs.length; i += 2) line.fill(INK, runs[i], runs[i + 1])

  const steps = stepsAround(stride)
  let rim = rimCells(line, stride, runs)
  while (rim.length > 0) {
    const exposed = peel(line, steps, rim, FIRST_HALF)
    const exposedLater = peel(line, steps, rim.concat(exposed), SECOND_HALF)
    rim = exposed.concat(exposedLater)
  }
  dropRedundant(line, steps)
  return line
}

function rimCells(line: Uint8Array, stride: number, runs: readonly number[]): number[] {
  const rim: number[] = []
  for (let i = 0; i < runs.length; i += 2) {
    for (let cell = runs[i]; cell < runs[i + 1]; cell++) {
      const isInside = line[cell - 1] && line[cell + 1] && line[cell - stride] && line[cell + stride]
      if (!isInside) rim.push(cell)
    }
  }
  return rim
}

/** Decides about all cells before removing any. Returns the cells whose surroundings changed. */
function peel(line: Uint8Array, steps: readonly number[], cells: readonly number[], rule: Rule): number[] {
  const removed = cells.filter((cell) => line[cell] === INK && rule[patternAt(line, cell, steps)] === 1)
  for (const cell of removed) line[cell] = PAPER

  const exposed: number[] = []
  for (const cell of removed) {
    for (const step of steps) {
      if (line[cell + step] !== INK) continue
      line[cell + step] = LISTED
      exposed.push(cell + step)
    }
  }
  for (const cell of exposed) line[cell] = INK
  return exposed
}

/** Takes the corner cells out of staircases, so that a cell with three neighbours really is a junction. */
function dropRedundant(line: Uint8Array, steps: readonly number[]): void {
  for (let cell = line.indexOf(INK); cell !== -1; cell = line.indexOf(INK, cell + 1)) {
    if (REDUNDANT[patternAt(line, cell, steps)] === 1) line[cell] = PAPER
  }
}

function patternAt(line: Uint8Array, cell: number, steps: readonly number[]): number {
  let pattern = 0
  for (let bit = 0; bit < NEIGHBOURS; bit++) pattern |= line[cell + steps[bit]] << bit
  return pattern
}

function ruleFor(allows: (pattern: number) => boolean): Rule {
  return Uint8Array.from({ length: PATTERNS }, (_, pattern) => (allows(pattern) ? 1 : 0))
}

function hasBit(pattern: number, bit: number): boolean {
  return ((pattern >> (bit % NEIGHBOURS)) & 1) === 1
}

function countBits(pattern: number): number {
  return Array.from({ length: NEIGHBOURS }, (_, bit) => hasBit(pattern, bit)).filter(Boolean).length
}

/** The same neighbourhood with the picture turned by a number of eighths. */
function turned(pattern: number, eighths: number): number {
  return ((pattern >> eighths) | (pattern << (NEIGHBOURS - eighths))) % PATTERNS
}

/** How many separate pieces the neighbours would fall into without the cell. Zero for a cell inside the ink. */
function sidesOf(pattern: number): number {
  const startsPiece = (bit: number): boolean => hasBit(pattern, bit + 1) || hasBit(pattern, bit + 2)
  return STRAIGHT.filter((bit) => !hasBit(pattern, bit) && startsPiece(bit)).length
}

function canPeel(pattern: number): boolean {
  const pairsBefore = STRAIGHT.filter((bit) => hasBit(pattern, bit + 7) || hasBit(pattern, bit)).length
  const pairsAfter = STRAIGHT.filter((bit) => hasBit(pattern, bit) || hasBit(pattern, bit + 1)).length
  const pairs = Math.min(pairsBefore, pairsAfter)
  const isHeld =
    hasBit(pattern, LEFT) && (hasBit(pattern, BELOW) || hasBit(pattern, BELOW + 1) || !hasBit(pattern, LEFT + 1))
  return sidesOf(pattern) === 1 && pairs >= 2 && pairs <= 3 && !isHeld
}
