import { isLine } from './decoration'
import { readNumbers } from './numbers'
import type { PropertyName } from './properties'
import type { Style } from './style'
import { parseLength } from './units'

/** Effects that are left out. The element is drawn without them, so whoever imports it should know. */
const EFFECTS = ['clip-path', 'mask', 'filter'] as const satisfies readonly PropertyName[]
const MARKERS = ['marker-start', 'marker-mid', 'marker-end'] as const satisfies readonly PropertyName[]

/** Newer ways to move or shape an element, which few drawing programs write. */
const CSS_ONLY = ['translate', 'rotate', 'scale', 'offset-path', 'd'] as const satisfies readonly PropertyName[]

/** Whether an element has a point for a marker to sit on. One is enough, even if no line is drawn from it. */
function hasPoint(element: Element): boolean {
  switch (element.localName) {
    case 'line':
      return true
    case 'path':
      return /^\s*m/i.test(element.getAttribute('d') ?? '')
    case 'polyline':
    case 'polygon':
      return readNumbers(element.getAttribute('points') ?? '').numbers.length > 1
    default:
      // The other shapes never carry markers.
      return false
  }
}

const usedOf = (names: readonly PropertyName[], style: Style): readonly PropertyName[] =>
  names.filter((name) => style[name] !== 'none')

export const usedEffects = (style: Style): readonly PropertyName[] => usedOf(EFFECTS, style)

export const unsupportedProperties = (style: Style): readonly PropertyName[] => [
  ...usedOf(CSS_ONLY, style),
  ...(['outline'] as const).filter((name) => isLine(style[name])),
]

export function usedMarkers(element: Element, style: Style): readonly PropertyName[] {
  const markers = usedOf(MARKERS, style)
  return markers.length > 0 && hasPoint(element) ? markers : []
}

/** A list of zeros makes a solid line. */
export const isDashed = (style: Style): boolean =>
  style['stroke-dasharray'].split(/[\s,]+/).some((dash) => (parseLength(dash)?.value ?? 0) > 0)
