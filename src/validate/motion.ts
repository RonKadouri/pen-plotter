import type { MoveEffect } from './line'
import type { Nozzle } from './pen'

/** Where the nozzle is, as far as the file has said. */
export interface Position {
  readonly x: number | null
  readonly y: number | null
  readonly z: number | null
}

/** Nobody knows where the nozzle is before the first movement, nor after homing. */
export const UNKNOWN: Position = { x: null, y: null, z: null }

export const isKnown = (position: Position): position is Nozzle =>
  position.x !== null && position.y !== null && position.z !== null

/** False for a line that only sets the speed. */
export const isMovement = ({ x, y, z }: MoveEffect): boolean => x !== null || y !== null || z !== null

export const follow = (position: Position, { x, y, z }: MoveEffect): Position => ({
  x: x ?? position.x,
  y: y ?? position.y,
  z: z ?? position.z,
})
