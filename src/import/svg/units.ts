import { NUMBER } from './numbers'

/** CSS fixes the inch at 96 pixels, and a plain number in SVG is a pixel. */
export const MM_PER_PX = 25.4 / 96

/** Text is not laid out, so font units take the browser's default size, and half of it for the x-height. */
const FONT_SIZE_PX = 16
const X_HEIGHT_PX = 8

const MM_PER_UNIT: ReadonlyMap<string, number> = new Map([
  ['px', MM_PER_PX],
  ['mm', 1],
  ['cm', 10],
  ['q', 0.25],
  ['in', 25.4],
  ['pt', 25.4 / 72],
  ['pc', 25.4 / 6],
  ['em', FONT_SIZE_PX * MM_PER_PX],
  ['rem', FONT_SIZE_PX * MM_PER_PX],
  ['ex', X_HEIGHT_PX * MM_PER_PX],
  ['ch', X_HEIGHT_PX * MM_PER_PX],
])

const LENGTH = new RegExp(`^(${NUMBER})([a-z]+|%)?$`, 'i')

export interface Length {
  readonly value: number
  /** In lower case. `px` when the file names no unit, `%` for a percentage. */
  readonly unit: string
}

/** Null when the text is not a length, `auto` and `calc()` included. */
export function parseLength(text: string): Length | null {
  const match = LENGTH.exec(text.trim())
  if (!match) return null
  const value = Number(match[1])
  const unit = (match[2] ?? 'px').toLowerCase()
  const isKnown = unit === '%' || MM_PER_UNIT.has(unit)
  return isKnown && Number.isFinite(value) ? { value, unit } : null
}

/** Percentages have no size of their own and count as 0 here. */
export function toMillimetres({ value, unit }: Length): number {
  return value * (MM_PER_UNIT.get(unit) ?? 0)
}

/** Pixels are SVG's user units. `percentBase` is the length that 100% stands for. */
export function toPixels({ value, unit }: Length, percentBase: number): number {
  if (unit === '%') return (value * percentBase) / 100
  // The ratio comes first so that pixels stay exactly as written.
  return value * ((MM_PER_UNIT.get(unit) ?? 0) / MM_PER_PX)
}
