import { HEIGHT_TEST, heightsOf } from '../core/heights'
import { MOVE_DRAW, MOVE_TRAVEL, MOVE_VERTICAL } from '../core/types'
import type { Point, Profile, Toolpath } from '../core/types'
import { SECONDS_PER_MINUTE } from './limits'
import { readLine, splitLines } from './line'
import { follow, UNKNOWN } from './motion'
import type { Position } from './motion'
import { createPen, distance, inkOf, tipAt, touches } from './pen'
import type { Nozzle, Pen } from './pen'

/** From here on a shift of the tip is sideways movement, not rounding: 0.02 mm, less a little float noise. */
const SIDEWAYS = 0.02 - 1e-9

/** What one line of the file makes the pen do. */
interface PenMove {
  readonly line: number
  /** MOVE_TRAVEL, MOVE_DRAW or MOVE_VERTICAL. */
  readonly kind: number
  /** Of the tip on the bed. A drawing move covers only the stretch on the paper. */
  readonly start: Point
  readonly end: Point
  readonly isTouchDown: boolean
  readonly isLift: boolean
  readonly seconds: number
}

/**
 * Reads the finished file back into what the pen will do, for the preview.
 * A file that breaks the rules is traced as far as it can be understood. The height test shows every line that
 * may leave ink, because where the paper is met is what it is to find out.
 */
export const traceToolpath = (text: string, profile: Profile, isHeightTest = false): Toolpath => pack(readMoves(splitLines(text), profile, isHeightTest))

/** The moves after the pause, or all of them when the file never pauses. */
function readMoves(lines: readonly string[], profile: Profile, isHeightTest: boolean): readonly PenMove[] {
  const pen = createPen(profile, isHeightTest ? HEIGHT_TEST.highestZ : profile.contactZ)
  const assumed = assumedStart(lines, isHeightTest ? HEIGHT_TEST.travelZ : heightsOf(profile).travelZ)
  let moves: PenMove[] = []
  let position = UNKNOWN
  let feed = 0
  let isPaused = false
  lines.forEach((raw, index) => {
    const { effect } = readLine(raw)
    if (effect.kind === 'pause' && !isPaused) {
      isPaused = true
      moves = []
    }
    if (effect.kind !== 'move') return
    feed = effect.feed ?? feed
    const next = follow(position, effect)
    if (!isSame(position, next)) moves.push(describeMove(index + 1, position, next, feed, pen, assumed))
    position = next
  })
  return moves
}

/**
 * Until the file names an axis, the nozzle is taken to be where that axis is first sent, so the way there counts as
 * nothing and the preview starts at the drawing instead of at a made-up corner. An unknown height is up in the air.
 */
function assumedStart(lines: readonly string[], travelZ: number): Nozzle {
  let x: number | null = null
  let y: number | null = null
  for (const raw of lines) {
    const { effect } = readLine(raw)
    if (effect.kind !== 'move') continue
    x ??= effect.x
    y ??= effect.y
    if (x !== null && y !== null) break
  }
  return { x: x ?? 0, y: y ?? 0, z: travelZ }
}

function describeMove(
  line: number,
  position: Position,
  next: Position,
  feed: number,
  pen: Pen,
  assumed: Nozzle,
): PenMove {
  const to = fillIn(next, assumed)
  const from = fillIn(position, to)
  const wasDown = position.z !== null && touches(pen, position.z)
  const isDown = next.z !== null && touches(pen, next.z)
  const isTouchDown = isDown && !wasDown
  const length = Math.sqrt((to.x - from.x) ** 2 + (to.y - from.y) ** 2 + (to.z - from.z) ** 2)
  return {
    line,
    ...(drawnPart(pen, from, to, isTouchDown) ?? undrawnPart(pen, position, next, from, to)),
    isTouchDown,
    isLift: wasDown && !isDown,
    seconds: feed > 0 ? (length / feed) * SECONDS_PER_MINUTE : 0,
  }
}

type Shown = Pick<PenMove, 'kind' | 'start' | 'end'>

/** The ink a move leaves. A touch without sideways movement is a dot; a press or release leaves nothing new. */
function drawnPart(pen: Pen, from: Nozzle, to: Nozzle, isTouchDown: boolean): Shown | null {
  const ink = inkOf(pen, from, to, pen.landingZ)
  if (ink === null) return null
  if (distance(ink.start, ink.end) >= SIDEWAYS) return { kind: MOVE_DRAW, ...ink }
  return isTouchDown ? { kind: MOVE_DRAW, start: ink.end, end: ink.end } : null
}

function undrawnPart(pen: Pen, position: Position, next: Position, from: Nozzle, to: Nozzle): Shown {
  const start = tipAt(pen, from)
  const end = tipAt(pen, to)
  // The first way to the drawing has no known length, but it is travel all the same.
  const isFirstWay = (position.x === null && next.x !== null) || (position.y === null && next.y !== null)
  const isSideways = isFirstWay || distance(start, end) >= SIDEWAYS
  return { kind: isSideways ? MOVE_TRAVEL : MOVE_VERTICAL, start, end }
}

const fillIn = ({ x, y, z }: Position, rest: Nozzle): Nozzle => ({ x: x ?? rest.x, y: y ?? rest.y, z: z ?? rest.z })

const isSame = (a: Position, b: Position): boolean => a.x === b.x && a.y === b.y && a.z === b.z

/** Puts the moves in flat arrays and adds them up. */
function pack(moves: readonly PenMove[]): Toolpath {
  const coords = new Float32Array(moves.length * 4)
  const kinds = new Uint8Array(moves.length)
  const lines = new Uint32Array(moves.length)
  const endTimes = new Float32Array(moves.length)
  let clock = 0
  moves.forEach(({ line, kind, start, end, seconds }, index) => {
    clock += seconds
    coords[index * 4] = start.x
    coords[index * 4 + 1] = start.y
    coords[index * 4 + 2] = end.x
    coords[index * 4 + 3] = end.y
    kinds[index] = kind
    lines[index] = line
    endTimes[index] = clock
  })
  const stats = {
    strokes: moves.filter((move) => move.isTouchDown).length,
    lifts: moves.filter((move) => move.isLift).length,
    drawLength: lengthOf(moves, MOVE_DRAW),
    travelLength: lengthOf(moves, MOVE_TRAVEL),
    seconds: clock,
  }
  return { count: moves.length, coords, kinds, lines, endTimes, stats }
}

const lengthOf = (moves: readonly PenMove[], kind: number): number =>
  moves.reduce((sum, move) => (move.kind === kind ? sum + distance(move.start, move.end) : sum), 0)
