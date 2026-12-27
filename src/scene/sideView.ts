import type { Point } from '../core/types'
import { liftFromPress, slipFromPress } from './assembly'

/**
 * The machine from its side, in millimetres: x towards you, y up. The zero point is
 * on the paper, where the pen first touches it.
 */
export interface SidePlacement {
  /** Shift of the mount and the nozzle, which are fixed to the print head. */
  readonly head: Point
  readonly tip: Point
  /** How far the carrier has slid up its sleeve. */
  readonly slide: number
}

/** The tail a line gets at its start when the head goes down by `press`. */
export const tailLength = (press: number, isCorrected: boolean): number => (isCorrected ? 0 : slipFromPress(press))

/** The head goes down by `press`; the paper holds the pen up. */
export function pressed(press: number, isCorrected: boolean): SidePlacement {
  return {
    head: { x: isCorrected ? 0 - slipFromPress(press) : 0, y: 0 - press },
    tip: { x: tailLength(press, isCorrected), y: 0 },
    slide: liftFromPress(press),
  }
}

/** The whole head in the air, with the carrier resting on the rim. */
export const raised = (by: number): SidePlacement => ({ head: { x: 0, y: by }, tip: { x: 0, y: by }, slide: 0 })
