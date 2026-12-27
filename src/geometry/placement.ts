import type { Bounds, Placement, Point } from '../core/types'
import type { InkBox } from './hull'

export interface PlacementMap {
  /** From drawing millimetres (y down) to paper millimetres (y away from you). */
  readonly toPaper: (point: Point) => Point
  /** The way back, for looking up what lies under a point on the paper. */
  readonly toDrawing: (point: Point) => Point
}

const toRadians = (degrees: number): number => (degrees * Math.PI) / 180

const middle = (box: Bounds): Point => ({ x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 })

/**
 * Scale, turn and move a drawing so the middle of `box` lands on the placement's centre.
 * SVG's y axis points down and the bed's points away from the user, so y is flipped once here.
 */
export function createPlacement(box: Bounds, { scale, rotationDeg, centerX, centerY }: Placement): PlacementMap {
  const origin = middle(box)
  // Clockwise as seen from above is a negative angle once y points up.
  const cos = Math.cos(toRadians(-rotationDeg))
  const sin = Math.sin(toRadians(-rotationDeg))

  const toPaper = ({ x, y }: Point): Point => {
    const right = (x - origin.x) * scale
    const up = (origin.y - y) * scale
    return { x: centerX + right * cos - up * sin, y: centerY + right * sin + up * cos }
  }

  const toDrawing = ({ x, y }: Point): Point => {
    const dx = (x - centerX) / scale
    const dy = (y - centerY) / scale
    return { x: origin.x + dx * cos + dy * sin, y: origin.y + dx * sin - dy * cos }
  }

  return { toPaper, toDrawing }
}

/** cos(90 degrees) is 6e-17, not 0. Anything this small is rounding, not size. */
const ROUNDING = 1e-9

/** The upright box around the turned ink at its own size, from the middle that `createPlacement` turns it about. */
function turnedBox(box: InkBox, rotationDeg: number): Bounds {
  const { toPaper } = createPlacement(box, { scale: 1, rotationDeg, centerX: 0, centerY: 0 })
  const { minX, minY, maxX, maxY } = box
  const corners = box.hull ?? [
    { x: minX, y: minY },
    { x: maxX, y: minY },
    { x: maxX, y: maxY },
    { x: minX, y: maxY },
  ]
  const turned = corners.map(toPaper)
  const [left, right] = ends(turned.map(({ x }) => x))
  const [front, back] = ends(turned.map(({ y }) => y))
  return { minX: left, minY: front, maxX: right, maxY: back }
}

/** The least and the greatest value, or twice the same when only rounding lies between them. */
function ends(values: readonly number[]): readonly [number, number] {
  const least = values.reduce((a, b) => Math.min(a, b), Infinity)
  const greatest = values.reduce((a, b) => Math.max(a, b), -Infinity)
  return greatest - least < ROUNDING ? [(least + greatest) / 2, (least + greatest) / 2] : [least, greatest]
}

/** The upright box, in paper millimetres, around the placed ink. Its middle is not always the placement's centre. */
export function placedBounds(box: InkBox, { scale, rotationDeg, centerX, centerY }: Placement): Bounds {
  const { minX, minY, maxX, maxY } = turnedBox(box, rotationDeg)
  return { minX: centerX + minX * scale, minY: centerY + minY * scale, maxX: centerX + maxX * scale, maxY: centerY + maxY * scale }
}

/** The largest scale at which the turned drawing still fits inside `area`. */
export function fitScale(box: InkBox, area: Bounds, rotationDeg: number): number {
  const { minX, minY, maxX, maxY } = turnedBox(box, rotationDeg)
  const byWidth = maxX > minX ? (area.maxX - area.minX) / (maxX - minX) : Infinity
  const byHeight = maxY > minY ? (area.maxY - area.minY) / (maxY - minY) : Infinity
  const scale = Math.min(byWidth, byHeight)
  return Number.isFinite(scale) ? scale : 1
}
