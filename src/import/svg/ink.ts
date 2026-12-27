import type { Setting } from './attributes'
import type { Color } from './color'
import { dilute, isClear, isWhite, NOTHING, parseColor, strongest } from './color'
import type { Paint } from './paint'
import { parseAlpha, parsePaint } from './paint'
import { followReference, hrefOf } from './references'
import type { Style, Styles } from './style'
import { parseLength } from './units'

/** What there is to see of an element's paint. Null where nothing shows. */
export interface Ink {
  readonly stroke: Color | null
  readonly fill: Color | null
}

const GRADIENTS = new Set(['linearGradient', 'radialGradient'])
/** Paints this importer cannot lay down as designed. They count as a dark colour. */
const OTHER_SERVERS = new Set(['pattern', 'hatch', 'meshgradient', 'solidcolor', 'solidColor'])

const DARK: Color = { lowest: 0, alpha: 1 }

/** What it takes to know how much of a paint is seen. */
export interface PaintSetting extends Setting {
  /** Of the element and of everything around it, multiplied. */
  readonly opacity: number
}

const toShare = (opacity: string): number => parseAlpha(opacity) ?? 1

export const opacityOf = (style: Style): number => toShare(style.opacity)

/** What `currentcolor` stands for. */
const currentColor = (style: Style): Color => parseColor(style.color) ?? DARK

/** So see-through that nothing inside can show either. */
export const isSeeThrough = (style: Style): boolean => opacityOf(style) === 0

/** Hidden with everything inside, whatever that says about itself. */
export const isHidden = (style: Style): boolean => style.display === 'none' || isSeeThrough(style)

/** White ink on white paper. */
export const isPaperWhite = ({ stroke, fill }: Ink): boolean =>
  fill !== null && isWhite(fill) && (stroke === null || isWhite(stroke))

const colorOfStop = (style: Style): Color =>
  dilute(parseColor(style['stop-color']) ?? currentColor(style), toShare(style['stop-opacity']))

/**
 * Works out one colour for a whole gradient. Browsers leave out a perfectly straight line whose gradient is measured
 * by the line's own box, which has no height. Here it counts like any other, because it is clearly meant to be there.
 */
function createGradientReader(root: Element, styles: Styles): (gradient: Element) => Color {
  // Thousands of shapes can share a gradient, and gradients can share their stops.
  const colors = new Map<Element, Color>()

  const read = (gradient: Element): Color => {
    const stops = [...gradient.children].filter(({ localName }) => localName === 'stop')
    if (stops.length > 0) return stops.map((stop) => colorOfStop(styles.inPlace(stop).style)).reduce(strongest)
    const template = followReference(root, hrefOf(gradient))
    return typeof template === 'string' ? NOTHING : colorOf(template)
  }
  const colorOf = (gradient: Element): Color => {
    const known = colors.get(gradient)
    if (known) return known
    // All that is found when a gradient takes its stops from itself, by whatever detour.
    colors.set(gradient, NOTHING)
    const color = read(gradient)
    colors.set(gradient, color)
    return color
  }
  return colorOf
}

/** Works out which colour a paint comes down to, for the elements of one document. */
export function createInkReader(root: Element, styles: Styles): (setting: PaintSetting) => Ink {
  const colorOfGradient = createGradientReader(root, styles)

  const resolve = (paint: Paint, property: 'fill' | 'stroke', setting: Setting): Color | null => {
    const { style, warn } = setting
    if (paint.kind === 'none') return null
    if (paint.kind === 'color') return paint.color
    if (paint.kind === 'current') return currentColor(style)
    const server = followReference(root, paint.href)
    if (typeof server !== 'string' && GRADIENTS.has(server.localName)) return colorOfGradient(server)
    if (typeof server !== 'string' && OTHER_SERVERS.has(server.localName)) {
      warn('unsupported-element', server.localName)
      return DARK
    }
    warn(server === 'external' ? 'external-reference' : 'missing-reference', property)
    return resolve(paint.fallback, property, setting)
  }

  const colorOf = (property: 'fill' | 'stroke', setting: PaintSetting): Color | null => {
    const { style, opacity } = setting
    const paint = parsePaint(style[property])
    const share = opacity * toShare(style[`${property}-opacity`])
    // Where not even black would show, nobody misses a paint that cannot be found.
    if (!paint || isClear(dilute(DARK, share))) return null
    const color = resolve(paint, property, setting)
    const seen = color && dilute(color, share)
    return seen && !isClear(seen) ? seen : null
  }

  const hasWidth = (style: Style): boolean => (parseLength(style['stroke-width'])?.value ?? 1) > 0

  return (setting) => ({
    stroke: hasWidth(setting.style) ? colorOf('stroke', setting) : null,
    fill: colorOf('fill', setting),
  })
}
