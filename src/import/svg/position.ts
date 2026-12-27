import type { Point } from '../../core/types'
import type { Setting } from './attributes'
import type { Matrix } from './matrix'
import { IDENTITY, multiply, translation } from './matrix'
import { parseCssOrigin, parseCssTransform, parseOriginAttribute, parseTransformAttribute } from './transform'

/** The transform as written. The CSS property replaces the attribute, even with `none`. */
function writtenTransform(element: Element, { style, viewport, warn }: Setting): Matrix {
  if (style.transform !== '') return parseCssTransform(style.transform, viewport) ?? IDENTITY
  const matrix = parseTransformAttribute(element.getAttribute('transform') ?? '')
  if (!matrix) warn('bad-value', 'transform')
  return matrix ?? IDENTITY
}

/**
 * An `svg` that is nobody's child, which means the outermost one or the copy that a `use` makes. That is a box
 * on a page, which turns around its middle. Everything else turns around the corner of its page.
 */
const isBox = (element: Element): boolean => element.localName === 'svg' && element.parentElement === null

/** What a transform turns around, in user units. The CSS property replaces the attribute here too. */
function pivotOf(element: Element, { style, viewport, warn }: Setting): Point {
  const fromCss = parseCssOrigin(style['transform-origin'], viewport)
  if (fromCss) return fromCss
  const written = element.getAttribute('transform-origin')?.trim()
  const fromAttribute = written ? parseOriginAttribute(written, viewport) : null
  if (written && !fromAttribute) warn('bad-value', 'transform-origin')
  return fromAttribute ?? (isBox(element) ? { x: viewport.width / 2, y: viewport.height / 2 } : { x: 0, y: 0 })
}

/** The transform of an element around its pivot. */
export function transformOf(element: Element, setting: Setting): Matrix {
  const matrix = writtenTransform(element, setting)
  if (matrix === IDENTITY) return IDENTITY
  const { style, warn } = setting
  if (style['transform-box'] !== 'view-box') warn('unsupported-attribute', 'transform-box')
  const { x, y } = pivotOf(element, setting)
  return multiply(multiply(translation(x, y), matrix), translation(-x, -y))
}
