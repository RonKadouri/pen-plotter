import type { Point } from '../core/types'
import type { PartsFrame } from './partsScene'
import type { Screen } from './view'

export const PART_NAMES = ['pen', 'carrier', 'mount', 'nozzle'] as const
export type PartName = (typeof PART_NAMES)[number]

/** A line from the part to the edge of the picture; the name stands on its outer end. */
export interface PartLabel {
  readonly isShown: boolean
  /** Where the line touches the part. */
  readonly x: number
  /** Height of the part, and of the line's outer end unless that place is taken. */
  readonly from: number
  readonly y: number
  /** The edge the name stands at. */
  readonly edge: number
}

/** The distance between the nozzle's tip and the pen's, as it shows on the screen. */
export interface HeightMark {
  readonly top: number
  readonly bottom: number
  readonly tip: Point
  readonly millimetres: number
}

export interface PartsLabels {
  readonly labels: Readonly<Record<PartName, PartLabel>>
  readonly height: HeightMark | null
}

/** The carrier gets a side of its own, next to the height. */
const ON_THE_LEFT: ReadonlySet<PartName> = new Set<PartName>(['carrier'])
/** Room for one line of text over each line. */
const LEAST_GAP = 34
const EDGE_ROOM = 30
/** Further apart than this the pen is being put in, not standing at a height. */
const LARGEST_HEIGHT = 20

const isInside = ({ x, y }: Point, { width, height }: Screen): boolean =>
  x > 0 && x < width && y > EDGE_ROOM && y < height

function heightOf({ tip, nozzle, clearance }: PartsFrame): HeightMark | null {
  if (Math.abs(clearance) > LARGEST_HEIGHT) return null
  return {
    top: Math.min(tip.y, nozzle.y),
    bottom: Math.max(tip.y, nozzle.y),
    tip,
    millimetres: Math.round(Math.abs(clearance)),
  }
}

export function partsLabels(frame: PartsFrame, screen: Screen): PartsLabels {
  const place = (name: PartName, y = frame[name].y): PartLabel => ({
    isShown: isInside(frame[name], screen),
    x: frame[name].x,
    from: frame[name].y,
    y,
    edge: ON_THE_LEFT.has(name) ? 0 : screen.width,
  })
  const height = heightOf(frame)
  const mount = place('mount')
  const nozzle = place('nozzle', Math.max(frame.nozzle.y, mount.y + LEAST_GAP))
  const pen = place('pen', Math.min(frame.pen.y, mount.y - LEAST_GAP))
  return {
    // Without a height to measure from it, the nozzle is only something hidden behind the mount.
    labels: { pen, mount, nozzle: { ...nozzle, isShown: nozzle.isShown && height !== null }, carrier: place('carrier') },
    height,
  }
}
