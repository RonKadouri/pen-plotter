import type { Point, Profile } from '../core/types'
import { HEIGHT_ROUNDING } from './limits'

/** Where the nozzle is on the bed, mm. */
export interface Nozzle {
  readonly x: number
  readonly y: number
  readonly z: number
}

/** How the pen hangs on the nozzle. */
export interface Pen {
  readonly right: number
  /** Towards the user, measured at the contact height. */
  readonly forward: number
  /** Nozzle height at which the tip first touches. Further down it slides. */
  readonly contactZ: number
  /** Where a moving pen most likely meets the paper: the contact height, unless that is still to be found out. */
  readonly landingZ: number
  /** The same as it may appear in the file: up to here the pen counts as down. */
  readonly touchZ: number
  /** The pen leans, so pressing 1 mm further down pushes the tip this much further forward. */
  readonly slide: number
}

/** The stretch of one move with the tip on the paper, on the bed. The tip runs straight from start to end. */
export interface Ink {
  readonly start: Point
  readonly end: Point
}

/** `landingZ` is given for the height test, where the paper may be met anywhere below its first line. */
export const createPen = ({ penOffset, contactZ, leanDeg }: Profile, landingZ: number = contactZ): Pen => ({
  right: penOffset.x,
  forward: penOffset.y,
  contactZ,
  landingZ,
  touchZ: landingZ + HEIGHT_ROUNDING,
  slide: Math.tan((leanDeg * Math.PI) / 180),
})

/** The pen tip on the bed. */
export const tipAt = ({ right, forward, contactZ, slide }: Pen, { x, y, z }: Nozzle): Point => ({
  x: x + right,
  y: y - forward - Math.max(0, contactZ - z) * slide,
})

export const touches = ({ touchZ }: Pen, z: number): boolean => z <= touchZ

/**
 * Null when the pen stays in the air. `landingZ` is the height at which a moving pen is taken to meet the paper:
 * `touchZ` to be on the safe side, `landingZ` for the most likely picture.
 */
export function inkOf(pen: Pen, from: Nozzle, to: Nozzle, landingZ: number): Ink | null {
  const startsDown = touches(pen, from.z)
  const endsDown = touches(pen, to.z)
  if (!startsDown && !endsDown) return null
  // Height changes evenly along a move, so the tip lands or leaves at one place only.
  const edge = (): Point => tipAt(pen, along(from, to, shareUntil(landingZ, from.z, to.z)))
  return { start: startsDown ? tipAt(pen, from) : edge(), end: endsDown ? tipAt(pen, to) : edge() }
}

/** How far along a move, from 0 to 1, it reaches a height. */
const shareUntil = (height: number, from: number, to: number): number =>
  Math.min(1, Math.max(0, (height - from) / (to - from)))

const along = (from: Nozzle, to: Nozzle, share: number): Nozzle => ({
  x: from.x + (to.x - from.x) * share,
  y: from.y + (to.y - from.y) * share,
  z: from.z + (to.z - from.z) * share,
})

/** How much of a move, from 0 to 1, takes place at a height or below it. */
export function shareBelow(height: number, from: number, to: number): number {
  const low = Math.min(from, to)
  const high = Math.max(from, to)
  if (high <= height) return 1
  if (low >= height) return 0
  return (height - low) / (high - low)
}

export const distance = (a: Point, b: Point): number => Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2)
