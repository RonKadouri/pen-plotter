import { readLength } from './attributes'
import { coversPage } from './background'
import { isOpaque, isWhite } from './color'
import type { Ink, PaintSetting } from './ink'
import { opacityOf } from './ink'
import type { Matrix } from './matrix'
import { multiply, translation } from './matrix'
import { mapSubPath } from './outline'
import type { Page } from './page'
import { parseUrl } from './paint'
import { transformOf } from './position'
import { followReference, hrefOf } from './references'
import { isShape, outlineOf } from './shapes'
import type { Style, Styles } from './style'
import type { Size } from './viewport'
import type { Warn } from './warnings'

interface Place {
  readonly style: Style
  readonly matrix: Matrix
  readonly viewport: Size
}

/** A shape that a clip or a mask lets things show through. */
interface Part {
  readonly shape: Element
  readonly setting: PaintSetting
  readonly matrix: Matrix
}

/** Whether an effect that this importer leaves out makes less of an element show than is drawn here. */
export type PartialCheck = (place: Place, page: Page) => boolean

const ignore: Warn = () => {}

const isCut = (style: Style): boolean => style['clip-path'] !== 'none' || style.mask !== 'none'

/** Drawing programs clip whole groups to the page. Such a clip or mask takes nothing away. */
export function createPartialCheck(
  root: Element,
  styles: Styles,
  inkOf: (setting: PaintSetting) => Ink,
): PartialCheck {
  /** The one shape in a clip or a mask, or the shape that a `use` there points to. None if less than all of it counts. */
  const partIn = (target: Element, { matrix, viewport }: Place): Part | null => {
    const [child, ...others] = target.children
    if (child === undefined || others.length > 0 || isCut(styles.inPlace(target).style)) return null
    const { style } = styles.inPlace(child)
    const setting = { style, viewport, opacity: opacityOf(style), warn: ignore }
    if (style.display === 'none' || isCut(style)) return null
    const place = multiply(matrix, transformOf(child, setting))
    if (isShape(child)) return style.visibility === 'visible' ? { shape: child, setting, matrix: place } : null
    const used = child.localName === 'use' ? followReference(root, hrefOf(child)) : 'missing'
    // Browsers clip to a shape only, and to nothing that a `use` finds behind another one or in a group.
    if (typeof used === 'string' || !isShape(used)) return null
    const start = translation(readLength(child, 'x', setting) ?? 0, readLength(child, 'y', setting) ?? 0)
    const { style: usedStyle } = styles.of(used, style)
    if (usedStyle.display === 'none' || usedStyle.visibility !== 'visible' || isCut(usedStyle)) return null
    const own = { ...setting, style: usedStyle, opacity: setting.opacity * opacityOf(usedStyle) }
    return { shape: used, setting: own, matrix: multiply(multiply(place, start), transformOf(used, own)) }
  }
  const isPageWide = ({ shape, setting, matrix }: Part, page: Page): boolean =>
    coversPage(outlineOf(shape, setting).map((subPath) => mapSubPath(subPath, matrix)), 'nonzero', page)
  const letsAllThrough = ({ setting }: Part): boolean => {
    const { fill, stroke } = inkOf(setting)
    return fill !== null && isWhite(fill) && isOpaque(fill) && (stroke === null || (isWhite(stroke) && isOpaque(stroke)))
  }
  const cutsOff = (property: 'clip-path' | 'mask', tag: 'clipPath' | 'mask', place: Place, page: Page): boolean => {
    const written = place.style[property]
    if (written === 'none') return false
    const url = parseUrl(written)
    const target = url ? followReference(root, url.href) : 'missing'
    if (typeof target === 'string' || target.localName !== tag) return true
    const isInBoxUnits = [...target.attributes].some(({ value }) => value === 'objectBoundingBox')
    const part = isInBoxUnits || target.hasAttribute('transform') ? null : partIn(target, place)
    return part === null || !isPageWide(part, page) || (tag === 'mask' && !letsAllThrough(part))
  }
  return (place, page) =>
    place.style['mix-blend-mode'] !== 'normal' ||
    cutsOff('clip-path', 'clipPath', place, page) ||
    cutsOff('mask', 'mask', place, page)
}
