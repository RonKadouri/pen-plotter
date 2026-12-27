import type { Point } from '../../core/types'

/** SVG's [a b c d e f]: x' = a*x + c*y + e and y' = b*x + d*y + f. */
export type Matrix = readonly [a: number, b: number, c: number, d: number, e: number, f: number]

export const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0]

const toRadians = (degrees: number): number => (degrees * Math.PI) / 180

export const translation = (x: number, y: number): Matrix => [1, 0, 0, 1, x, y]

export const scaling = (x: number, y: number): Matrix => [x, 0, 0, y, 0, 0]

/** Clockwise on screen, because SVG's y axis points down. */
export function rotation(degrees: number): Matrix {
  const cos = Math.cos(toRadians(degrees))
  const sin = Math.sin(toRadians(degrees))
  return [cos, sin, -sin, cos, 0, 0]
}

export const skewing = (xDegrees: number, yDegrees: number): Matrix => [
  1,
  Math.tan(toRadians(yDegrees)),
  Math.tan(toRadians(xDegrees)),
  1,
  0,
  0,
]

/** The matrix that applies `inner` first and `outer` second. */
export function multiply(outer: Matrix, inner: Matrix): Matrix {
  const [a, b, c, d, e, f] = outer
  const [g, h, i, j, k, l] = inner
  return [a * g + c * h, b * g + d * h, a * i + c * j, b * i + d * j, a * k + c * l + e, b * k + d * l + f]
}

export function applyMatrix([a, b, c, d, e, f]: Matrix, { x, y }: Point): Point {
  return { x: a * x + c * y + e, y: b * x + d * y + f }
}

/** True for a matrix that squeezes everything onto a line or a point, so that nothing is left to see. */
export const isFlat = ([a, b, c, d]: Matrix): boolean => a * d - b * c === 0
