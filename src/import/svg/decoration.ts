import { isWhite, parseColor } from './color'
import { splitOutside } from './css'
import type { PropertyName } from './properties'
import type { Style } from './style'
import { parseLength } from './units'

const PICTURE = /(?:url|gradient|image|image-set)\(/i
const LINE = /\b(?:solid|dashed|dotted|double|groove|ridge|inset|outset)\b/

/** Whether a CSS background paints anything but white. */
const isTinted = (background: string): boolean =>
  PICTURE.test(background) ||
  splitOutside(background, ' ').some((part) => {
    const color = parseColor(part)
    return color !== null && !isWhite(color)
  })

/** Whether a CSS `border` or `outline` can be seen on white paper. */
export const isLine = (value: string): boolean =>
  LINE.test(value) &&
  splitOutside(value, ' ').every((part) => {
    const color = parseColor(part)
    return parseLength(part)?.value !== 0 && (color === null || !isWhite(color))
  })

/** What CSS paints behind and around the page. A browser shows it with the drawing, but it is no part of it. */
export const decorationsOfPage = (style: Style): readonly PropertyName[] => [
  ...(['background', 'background-image'] as const).filter((name) => isTinted(style[name])),
  ...(['border'] as const).filter((name) => isLine(style[name])),
]
