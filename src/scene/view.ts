import type { Point } from '../core/types'
import type { Vector } from './assembly'

/**
 * A camera described in plain numbers, so the page can show the drawing in the
 * right perspective before the 3D library has loaded, or without it.
 */
export interface View {
  /** The point in the middle of the picture, before the offset. */
  readonly target: Vector
  readonly distance: number
  /** 0 looks straight away from you; positive stands to the right. */
  readonly azimuthDeg: number
  readonly elevationDeg: number
  /** Vertical field of view. */
  readonly fovDeg: number
  /** Shifts the whole picture on the screen, px, to the right and down. */
  readonly offset: readonly [x: number, y: number]
}

export interface Screen {
  readonly width: number
  readonly height: number
}

const radians = (degrees: number): number => (degrees * Math.PI) / 180

const subtract = (a: Vector, b: Vector): Vector => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: Vector, b: Vector): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Vector, b: Vector): Vector => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const normalize = (v: Vector): Vector => {
  const length = Math.hypot(...v)
  return [v[0] / length, v[1] / length, v[2] / length]
}

const UP: Vector = [0, 0, 1]

export function eyeOf({ target, distance, azimuthDeg, elevationDeg }: View): Vector {
  const [azimuth, elevation] = [radians(azimuthDeg), radians(elevationDeg)]
  const level = distance * Math.cos(elevation)
  return [
    target[0] + level * Math.sin(azimuth),
    target[1] - level * Math.cos(azimuth),
    target[2] + distance * Math.sin(elevation),
  ]
}

/** Tells where a point on or above the bed, in millimetres, lands on the screen, in pixels. */
export function createProjector(view: View, { width, height }: Screen): (point: Vector) => Point {
  const eye = eyeOf(view)
  const forward = normalize(subtract(view.target, eye))
  const right = normalize(cross(forward, UP))
  const up = cross(right, forward)
  const zoom = height / 2 / Math.tan(radians(view.fovDeg) / 2)
  return (point) => {
    const ray = subtract(point, eye)
    const size = zoom / dot(forward, ray)
    return {
      x: width / 2 + view.offset[0] + size * dot(right, ray),
      y: height / 2 + view.offset[1] - size * dot(up, ray),
    }
  }
}
