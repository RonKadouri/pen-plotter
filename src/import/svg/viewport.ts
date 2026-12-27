import type { Matrix } from './matrix'
import { readNumbers } from './numbers'
import type { Length } from './units'
import { MM_PER_PX, toMillimetres } from './units'

export interface Size {
  readonly width: number
  readonly height: number
}

export interface ViewBox extends Size {
  readonly x: number
  readonly y: number
}

export interface AspectRatio {
  /** Share of the spare room that goes before the picture: 0 for Min, 0.5 for Mid, 1 for Max. */
  readonly alignX: number
  readonly alignY: number
  readonly mode: 'meet' | 'slice' | 'none'
}

export const DEFAULT_ASPECT: AspectRatio = { alignX: 0.5, alignY: 0.5, mode: 'meet' }

/** What browsers give a picture that says nothing about its size. */
const DEFAULT_SIZE: Size = { width: 300 * MM_PER_PX, height: 150 * MM_PER_PX }

const ASPECT = /^(?:none|x(Min|Mid|Max)Y(Min|Mid|Max))(?:\s+(meet|slice))?$/
const SHARE: Readonly<Record<string, number>> = { Min: 0, Mid: 0.5, Max: 1 }

/** Null when the text is not four numbers or the box has no area. */
export function parseViewBox(text: string): ViewBox | null {
  const { numbers, isComplete } = readNumbers(text)
  if (!isComplete || numbers.length !== 4) return null
  const [x, y, width, height] = numbers
  return width > 0 && height > 0 ? { x, y, width, height } : null
}

export function parseAspectRatio(text: string): AspectRatio | null {
  const match = ASPECT.exec(text.trim())
  if (!match) return null
  const [, x, y, mode] = match
  if (!x || !y) return { alignX: 0, alignY: 0, mode: 'none' }
  return { alignX: SHARE[x], alignY: SHARE[y], mode: mode === 'slice' ? 'slice' : 'meet' }
}

/** Maps the view box onto a viewport of the given size whose own corner is at 0,0. */
export function fitViewBox(box: ViewBox, target: Size, { alignX, alignY, mode }: AspectRatio): Matrix {
  const stretchX = target.width / box.width
  const stretchY = target.height / box.height
  const uniform = mode === 'slice' ? Math.max(stretchX, stretchY) : Math.min(stretchX, stretchY)
  const scaleX = mode === 'none' ? stretchX : uniform
  const scaleY = mode === 'none' ? stretchY : uniform
  return [
    scaleX,
    0,
    0,
    scaleY,
    (target.width - box.width * scaleX) * alignX - box.x * scaleX,
    (target.height - box.height * scaleY) * alignY - box.y * scaleY,
  ]
}

/** A percentage of the browser window means nothing on paper, so it counts as missing. */
const inMillimetres = (length: Length | null): number | null =>
  length === null || length.unit === '%' ? null : toMillimetres(length)

/** The size of the whole picture in millimetres, worked out from whatever the file gives. */
export function rootSize(width: Length | null, height: Length | null, box: ViewBox | null): Size {
  const wide = inMillimetres(width)
  const high = inMillimetres(height)
  if (wide !== null && high !== null) return { width: wide, height: high }
  if (!box) return { width: wide ?? DEFAULT_SIZE.width, height: high ?? DEFAULT_SIZE.height }
  if (wide !== null) return { width: wide, height: (wide * box.height) / box.width }
  if (high !== null) return { width: (high * box.width) / box.height, height: high }
  return { width: box.width * MM_PER_PX, height: box.height * MM_PER_PX }
}
