import { CLIP_MARGIN, PRINTERS } from '../core/printers'
import type { Bounds, Point } from '../core/types'
import { fileHeights } from './file-heights'
import type { FileHeights } from './file-heights'
import { finding, NO_FINDINGS, orUnknown, rounded } from './findings'
import type { Finding } from './findings'
import { drawsAtHeight, inkLength, inkOn, STILL } from './ink'
import type { Touch } from './ink'
import { HEIGHT_ROUNDING, LIFT_Z, MAX_DRAW_SPEED, MAX_TRAVEL_SPEED } from './limits'
import type { SafetyContext } from './limits'
import { showCommand } from './line'
import type { MoveEffect } from './line'
import type { Position } from './motion'
import { shareBelow, tipAt, touches } from './pen'

/** The numbers a movement is judged by. */
export interface Limits extends FileHeights {
  /** Farthest nozzle position on x and y. */
  readonly bed: Point
  /** Highest nozzle position. */
  readonly maxZ: number
  /** The part of the sheet that lies on the bed, in bed coordinates. */
  readonly sheet: Bounds
  /** The sheet's front-left corner on the bed. */
  readonly origin: Point
  /** How far left and right the tip may go on the bed. */
  readonly betweenClips: { readonly min: number; readonly max: number }
}

/** One G0 or G1 line that moves the nozzle, in its context. */
export interface Move {
  readonly raw: string
  readonly effect: MoveEffect
  readonly from: Position
  readonly to: Position
  /** mm per second. 0 before the first F. */
  readonly speed: number
  readonly isBeforePause: boolean
  readonly isFirstAfterHoming: boolean
  /** How far the tip goes sideways in the air below the travel height, mm. */
  readonly drift: number
  /** The same for the lines before this one, since the tip last left the paper or came down from the travel height. */
  readonly driftBefore: number
  /** What the pen has done on the paper before this move. */
  readonly touch: Touch
}

type MoveRule = (move: Move, limits: Limits) => readonly Finding[]

/** The file is written to 0.01 mm. The last digits absorb float noise at exactly the limit. */
const SHEET_TOLERANCE = 0.02 + 1e-9

export function limitsOf(context: SafetyContext): Limits {
  const { profile, paper } = context
  // The printer ends where it ends, whatever bed a profile claims.
  const printer = PRINTERS[profile.printer]
  const bed = { x: Math.min(profile.bed.x, printer.bed.x), y: Math.min(profile.bed.y, printer.bed.y) }
  return {
    ...fileHeights(context),
    bed,
    maxZ: printer.height,
    sheet: {
      minX: Math.max(paper.originX, 0),
      minY: Math.max(paper.originY, 0),
      maxX: Math.min(paper.originX + paper.width, bed.x),
      maxY: Math.min(paper.originY + paper.height, bed.y),
    },
    origin: { x: paper.originX, y: paper.originY },
    betweenClips: { min: CLIP_MARGIN, max: bed.x - CLIP_MARGIN },
  }
}

/** True for an unknown height too: whatever cannot be shown to be clear of the paper is not. */
const isLow = (z: number | null, { clearZ }: Limits): boolean => z === null || !(z >= clearZ)

const isDown = (z: number | null, { pen }: Limits): boolean => z !== null && touches(pen, z)

/** Between the paper and the travel height, where the pen may only go straight up or down. */
export const isHovering = (z: number | null, limits: Limits): boolean => isLow(z, limits) && !isDown(z, limits)

/** How far the tip goes sideways during the part of a move that hovers. */
export function driftOf(from: Position, to: Position, { pen, clearZ }: Limits): number {
  const sideways = sidewaysOf(from, to)
  if (from.z === null || to.z === null) return sideways
  const share = shareBelow(clearZ, from.z, to.z) - shareBelow(pen.touchZ, from.z, to.z)
  // Not simply the product: an unknown distance is Infinity, and Infinity * 0 is NaN.
  return share > 0 ? sideways * share : 0
}

function sidewaysOf(from: Position, to: Position): number {
  if (from.x === to.x && from.y === to.y) return 0
  if (from.x === null || from.y === null || to.x === null || to.y === null) return Infinity
  return Math.sqrt((to.x - from.x) ** 2 + (to.y - from.y) ** 2)
}

/** Rule 6. */
const liftsAfterHoming: MoveRule = ({ isFirstAfterHoming, effect: { x, y, z }, raw }) => {
  const isLift = x === null && y === null && z !== null && z >= LIFT_Z
  return !isFirstAfterHoming || isLift ? NO_FINDINGS : [finding('first-move-not-lift', { text: showCommand(raw) })]
}

/** Rule 7. */
const staysUpBeforePause: MoveRule = ({ isBeforePause, effect: { z } }, limits) =>
  isBeforePause && z !== null && isLow(z, limits) ? [finding('descent-before-pause', { z })] : NO_FINDINGS

/** Rule 8. */
const staysAboveMinimum: MoveRule = ({ effect: { z } }, { minZ, lowestZ }) =>
  z === null || z >= lowestZ ? NO_FINDINGS : [finding('too-low', { z, min: orUnknown(minZ) })]

/** The rest of rule 8. */
const drawsWhereItMay: MoveRule = ({ from, to, touch }, limits) => drawsAtHeight(from, to, touch, limits)

/** Rule 9. Judged by the tip: a press moves the nozzle sideways and keeps the tip in place. */
const travelsClear: MoveRule = (move, limits) => {
  const { from, to, effect, speed, driftBefore, drift } = move
  if (!isLow(from.z, limits) && !isLow(to.z, limits)) return NO_FINDINGS
  const isDragged = drift > 0 && driftBefore + drift > STILL
  const isRushed = speed > MAX_DRAW_SPEED && inkLength(inkOn(from, to, limits.pen)) > STILL
  if (!effect.rapid && !isDragged && !isRushed) return NO_FINDINGS
  const lowest = from.z === null || to.z === null ? null : Math.min(from.z, to.z)
  return [finding('low-travel', { z: orUnknown(lowest), min: orUnknown(limits.travelZ) })]
}

/** Rule 10. A height below zero is left to rule 8. */
const staysOverBed: MoveRule = ({ effect: { x, y, z } }, { bed, maxZ }) => [
  ...outOfRange('X', x, 0, bed.x),
  ...outOfRange('Y', y, 0, bed.y),
  ...outOfRange('Z', z, -Infinity, maxZ),
]

const outOfRange = (axis: string, value: number | null, min: number, max: number): readonly Finding[] =>
  value === null || (value >= min - HEIGHT_ROUNDING && value <= max + HEIGHT_ROUNDING)
    ? NO_FINDINGS
    : [finding('nozzle-out-of-bed', { axis, value, max: orUnknown(max) })]

/** Rule 11. The tip runs straight and the sheet has no hollows, so the two ends of the ink stand for all of it. */
const staysOnSheet: MoveRule = ({ from, to }, limits) => {
  const inks = limits.possiblePens.flatMap((pen) => inkOn(from, to, pen) ?? [])
  if (inks.length === 0) return isDown(to.z, limits) ? [finding('position-unknown')] : NO_FINDINGS
  const outside = inks.flatMap(({ start, end }) => [start, end]).find((tip) => !isOnSheet(tip, limits.sheet))
  if (outside === undefined) return NO_FINDINGS
  const { origin } = limits
  return [finding('tip-off-paper', { x: rounded(outside.x - origin.x), y: rounded(outside.y - origin.y) })]
}

const isOnSheet = ({ x, y }: Point, { minX, minY, maxX, maxY }: Bounds): boolean =>
  isBetween(x, minX, maxX) && isBetween(y, minY, maxY)

const isBetween = (value: number, min: number, max: number): boolean =>
  value >= min - SHEET_TOLERANCE && value <= max + SHEET_TOLERANCE

/** Rule 11 as well. The clips are as high as the pen is low, so this holds in the air too, once the pen is in its place. */
const staysBetweenClips: MoveRule = ({ from, to, isBeforePause }, { pen, betweenClips }) => {
  if (isBeforePause) return NO_FINDINGS
  const { min, max } = betweenClips
  const outside = [to.x, from.x].flatMap((x) => (x === null ? [] : tipAt(pen, { x, y: 0, z: 0 }).x)).find((x) => !(x >= min - HEIGHT_ROUNDING && x <= max + HEIGHT_ROUNDING))
  return outside === undefined ? NO_FINDINGS : [finding('tip-at-clips', { x: rounded(outside), min, max: orUnknown(max) })]
}

/** Rule 12. A move from an unknown height may start on the paper, so it gets the lower limit. */
const keepsSpeed: MoveRule = ({ from, to, speed }, limits) => {
  if (!(speed > 0)) return [finding('speed-missing')]
  const isDrawing = isDown(from.z, limits) || isDown(to.z, limits)
  const mayTouch = isDrawing || from.z === null || to.z === null
  const max = mayTouch ? MAX_DRAW_SPEED : MAX_TRAVEL_SPEED
  if (speed <= max) return NO_FINDINGS
  return [finding(isDrawing ? 'draw-too-fast' : 'travel-too-fast', { speed: rounded(speed), max })]
}

const MOVE_RULES: readonly MoveRule[] = [
  liftsAfterHoming,
  staysUpBeforePause,
  staysAboveMinimum,
  drawsWhereItMay,
  travelsClear,
  staysOverBed,
  staysOnSheet,
  staysBetweenClips,
  keepsSpeed,
]

/** Rules 6 to 12 for one movement. */
export const checkMove = (move: Move, limits: Limits): readonly Finding[] =>
  MOVE_RULES.flatMap((rule) => rule(move, limits))
