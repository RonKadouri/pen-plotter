import type { Color } from './color'
import { parseColor } from './color'
import { NUMBER } from './numbers'

/** What `fill` and `stroke` can say. */
export type Paint =
  | { readonly kind: 'none' }
  /** The value of the `color` property. */
  | { readonly kind: 'current' }
  | { readonly kind: 'color'; readonly color: Color }
  /** A gradient or a pattern. `fallback` is for a reference that leads nowhere. */
  | { readonly kind: 'server'; readonly href: string; readonly fallback: Paint }

/** An address in the form `url(#name)`, and what is written after it. */
export interface Url {
  readonly href: string
  readonly rest: string
}

const NO_PAINT: Paint = { kind: 'none' }
const URL_AND_REST = /^url\((?:\s*"([^"]*)"\s*|\s*'([^']*)'\s*|([^"')]*))\)(.*)$/is
const ALPHA = new RegExp(`^(${NUMBER})(%?)$`)

/** Null when the text does not start with an address. */
export function parseUrl(text: string): Url | null {
  const match = URL_AND_REST.exec(text.trim())
  if (!match) return null
  const [, doubleQuoted, singleQuoted, bare, rest] = match
  return { href: (doubleQuoted ?? singleQuoted ?? bare).trim(), rest: rest.trim() }
}

function parsePlainPaint(text: string): Paint | null {
  const value = text.toLowerCase()
  if (value === 'none') return NO_PAINT
  if (value === 'currentcolor') return { kind: 'current' }
  const color = parseColor(value)
  return color && { kind: 'color', color }
}

/** Null when the text is not a paint. */
export function parsePaint(text: string): Paint | null {
  const url = parseUrl(text)
  if (!url) return parsePlainPaint(text.trim())
  const fallback = url.rest === '' ? NO_PAINT : parsePlainPaint(url.rest)
  return fallback && { kind: 'server', href: url.href, fallback }
}

/** An opacity from 0 to 1, written as a number or a percentage. Null when it is neither. */
export function parseAlpha(text: string): number | null {
  const match = ALPHA.exec(text.trim())
  if (!match) return null
  const value = match[2] ? Number(match[1]) / 100 : Number(match[1])
  return Math.min(1, Math.max(0, value))
}
