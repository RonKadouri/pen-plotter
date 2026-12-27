import type { Point, Segment } from '../../core/types'
import { applyMatrix, multiply, rotation, scaling, translation } from './matrix'

/** An elliptical arc as path data describes it. */
export interface Arc {
  readonly rx: number
  readonly ry: number
  /** Of the ellipse's x axis, in degrees. */
  readonly rotation: number
  /** Take the longer way round. */
  readonly isLarge: boolean
  /** Clockwise on screen, called `sweep` in path data. */
  readonly isClockwise: boolean
}

/** A cubic follows this much of a circle to within a few millionths of its radius. */
const MAX_PIECE = Math.PI / 4

/** Keeps a rounding error from splitting a quarter circle into three. */
const ROUNDING = 1e-9

/** An arc that turns less than this is straight for any eye, and its centre is too far away to compute with. */
const MIN_HALF_TURN = Math.PI / 2e6

const middleOf = (one: Point, other: Point): Point => ({ x: (one.x + other.x) / 2, y: (one.y + other.y) / 2 })

/** Cubics along the unit circle around `center`, by the usual rule for the length of the handles. */
function unitCirclePieces(center: Point, startAngle: number, turn: number): readonly (Segment & { kind: 'cubic' })[] {
  const count = Math.max(1, Math.ceil(Math.abs(turn) / MAX_PIECE - ROUNDING))
  const step = turn / count
  const handle = (4 / 3) * Math.tan(step / 4)
  const pointAt = (angle: number, along: number): Point => ({
    x: center.x + Math.cos(angle) - along * Math.sin(angle),
    y: center.y + Math.sin(angle) + along * Math.cos(angle),
  })
  return Array.from({ length: count }, (_, index) => {
    const from = startAngle + index * step
    return { kind: 'cubic', c1: pointAt(from, handle), c2: pointAt(from + step, -handle), to: pointAt(from + step, 0) }
  })
}

/**
 * Turns an arc into cubics. The ellipse is first squeezed into a circle of radius 1 with the
 * middle of the chord at 0,0, where the centre and the angles follow from the chord alone.
 */
export function arcSegments(from: Point, arc: Arc, to: Point): readonly Segment[] {
  if (from.x === to.x && from.y === to.y) return []
  const rx = Math.abs(arc.rx)
  const ry = Math.abs(arc.ry)
  if (rx === 0 || ry === 0) return [{ kind: 'line', to }]

  const toUnit = multiply(scaling(1 / rx, 1 / ry), rotation(-arc.rotation))
  const chord = applyMatrix(toUnit, { x: (from.x - to.x) / 2, y: (from.y - to.y) / 2 })
  const halfChord = Math.hypot(chord.x, chord.y)
  // Radii that cannot reach from end to end grow until they just do.
  const growth = Math.max(1, halfChord)
  const [x, y] = [chord.x / growth, chord.y / growth]
  const sine = Math.min(1, halfChord)
  const cosine = Math.sqrt((1 - sine) * (1 + sine))
  const halfTurn = Math.atan2(sine, cosine)
  if (halfTurn < MIN_HALF_TURN && !arc.isLarge) return [{ kind: 'line', to }]

  const side = arc.isLarge === arc.isClockwise ? -cosine / sine : cosine / sine
  const center = { x: side * y, y: -side * x }
  const turn = arc.isLarge ? 2 * Math.PI - 2 * halfTurn : 2 * halfTurn
  const startAngle = Math.atan2(y - center.y, x - center.x)

  const middle = middleOf(from, to)
  const toPage = multiply(
    multiply(translation(middle.x, middle.y), rotation(arc.rotation)),
    scaling(rx * growth, ry * growth),
  )
  const pieces = unitCirclePieces(center, startAngle, arc.isClockwise ? turn : -turn)
  return pieces.map(({ c1, c2, to: end }, index) => ({
    kind: 'cubic',
    c1: applyMatrix(toPage, c1),
    c2: applyMatrix(toPage, c2),
    // The next line starts at the point that was written, not next to it.
    to: index === pieces.length - 1 ? to : applyMatrix(toPage, end),
  }))
}
