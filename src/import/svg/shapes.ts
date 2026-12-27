import type { Point, SubPath } from '../../core/types'
import type { LengthName, Setting } from './attributes'
import { readLength } from './attributes'
import { readNumbers } from './numbers'
import type { Outline } from './outline'
import { createOutline } from './outline'
import { parsePath } from './path'
import type { Warn } from './warnings'

/** Draws an element's outline in its own user units. Sizes of zero draw nothing, as SVG says. */
type Draw = (element: Element, setting: Setting) => readonly SubPath[]

type ShapeName = 'path' | 'line' | 'polyline' | 'polygon' | 'rect' | 'circle' | 'ellipse'

const lengthOf = (element: Element, name: LengthName, setting: Setting): number =>
  readLength(element, name, setting) ?? 0

/** A radius that is not given is the same as the other one. */
function readRadii(element: Element, setting: Setting): { readonly rx: number; readonly ry: number } {
  const rx = readLength(element, 'rx', setting)
  const ry = readLength(element, 'ry', setting)
  return { rx: rx ?? ry ?? 0, ry: ry ?? rx ?? 0 }
}

/** A quarter of an ellipse, clockwise. */
function quarterTo(outline: Outline, rx: number, ry: number, to: Point): void {
  outline.arcTo({ rx, ry, rotation: 0, isLarge: false, isClockwise: true }, to)
}

const drawRect: Draw = (element, setting) => {
  const left = lengthOf(element, 'x', setting)
  const top = lengthOf(element, 'y', setting)
  const width = lengthOf(element, 'width', setting)
  const height = lengthOf(element, 'height', setting)
  if (width === 0 || height === 0) return []
  const radii = readRadii(element, setting)
  const isRound = radii.rx > 0 && radii.ry > 0
  const rx = isRound ? Math.min(radii.rx, width / 2) : 0
  const ry = isRound ? Math.min(radii.ry, height / 2) : 0
  const [right, bottom] = [left + width, top + height]

  // Corners without a radius and sides without a length leave nothing behind.
  const outline = createOutline()
  outline.moveTo({ x: left + rx, y: top })
  outline.lineTo({ x: right - rx, y: top })
  quarterTo(outline, rx, ry, { x: right, y: top + ry })
  outline.lineTo({ x: right, y: bottom - ry })
  quarterTo(outline, rx, ry, { x: right - rx, y: bottom })
  outline.lineTo({ x: left + rx, y: bottom })
  quarterTo(outline, rx, ry, { x: left, y: bottom - ry })
  if (isRound) {
    outline.lineTo({ x: left, y: top + ry })
    quarterTo(outline, rx, ry, { x: left + rx, y: top })
  }
  outline.close()
  return outline.finish()
}

function drawEllipse(element: Element, setting: Setting, rx: number, ry: number): readonly SubPath[] {
  if (rx === 0 || ry === 0) return []
  const x = lengthOf(element, 'cx', setting)
  const y = lengthOf(element, 'cy', setting)
  const outline = createOutline()
  outline.moveTo({ x: x + rx, y })
  quarterTo(outline, rx, ry, { x, y: y + ry })
  quarterTo(outline, rx, ry, { x: x - rx, y })
  quarterTo(outline, rx, ry, { x, y: y - ry })
  quarterTo(outline, rx, ry, { x: x + rx, y })
  outline.close()
  return outline.finish()
}

const drawLine: Draw = (element, setting) => {
  const outline = createOutline()
  outline.moveTo({ x: lengthOf(element, 'x1', setting), y: lengthOf(element, 'y1', setting) })
  outline.lineTo({ x: lengthOf(element, 'x2', setting), y: lengthOf(element, 'y2', setting) })
  return outline.finish()
}

function readPoints(element: Element, warn: Warn): readonly Point[] {
  const { numbers, isComplete } = readNumbers(element.getAttribute('points') ?? '')
  if (!isComplete || numbers.length % 2 !== 0) warn('bad-value', 'points')
  const count = Math.floor(numbers.length / 2)
  return Array.from({ length: count }, (_, index) => ({ x: numbers[2 * index], y: numbers[2 * index + 1] }))
}

function drawPoints(element: Element, warn: Warn, isClosed: boolean): readonly SubPath[] {
  const [first, ...rest] = readPoints(element, warn)
  if (!first) return []
  const outline = createOutline()
  outline.moveTo(first)
  rest.forEach(outline.lineTo)
  if (isClosed) outline.close()
  return outline.finish()
}

const drawPath: Draw = (element, { warn }) => {
  const { subPaths, isComplete } = parsePath(element.getAttribute('d') ?? '')
  if (!isComplete) warn('bad-path', 'path')
  return subPaths
}

const SHAPES: Readonly<Record<ShapeName, Draw>> = {
  path: drawPath,
  line: drawLine,
  polyline: (element, { warn }) => drawPoints(element, warn, false),
  polygon: (element, { warn }) => drawPoints(element, warn, true),
  rect: drawRect,
  circle: (element, setting) => {
    const radius = lengthOf(element, 'r', setting)
    return drawEllipse(element, setting, radius, radius)
  },
  ellipse: (element, setting) => {
    const { rx, ry } = readRadii(element, setting)
    return drawEllipse(element, setting, rx, ry)
  },
}

const isShapeName = (name: string): name is ShapeName => Object.hasOwn(SHAPES, name)

export const isShape = ({ localName }: Element): boolean => isShapeName(localName)

/** The outline of a shape element in its own user units, open where the file leaves it open. */
export function outlineOf(element: Element, setting: Setting): readonly SubPath[] {
  return isShapeName(element.localName) ? SHAPES[element.localName](element, setting) : []
}
