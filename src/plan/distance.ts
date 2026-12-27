import type { Point } from '../core/types'

/**
 * Browsers agree on Math.sqrt to the last digit but not on Math.hypot, and one digit
 * can decide which of two strokes is nearer.
 */
export function distance(a: Point, b: Point): number {
  const dx = a.x - b.x
  const dy = a.y - b.y
  return Math.sqrt(dx * dx + dy * dy)
}
