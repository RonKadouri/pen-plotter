import type { Setting } from './attributes'
import { readLength } from './attributes'
import { canShow } from './elements'
import type { Ink, PaintSetting } from './ink'
import { isHidden } from './ink'
import { hrefOf } from './references'
import type { Styles } from './style'

/** Whether an element that this importer cannot draw would have shown something in a browser. */
export type ShowCheck = (element: Element, setting: PaintSetting) => boolean

/** The DOM's numbers for the two kinds of nodes that hold plain characters. */
const TEXT_NODE = 3
const CDATA_NODE = 4

const hasOwnText = (element: Element): boolean =>
  [...element.childNodes].some(
    ({ nodeType, nodeValue }) => (nodeType === TEXT_NODE || nodeType === CDATA_NODE) && nodeValue?.trim() !== '',
  )

const hasSize: ShowCheck = (element, setting) =>
  readLength(element, 'width', setting) !== 0 && readLength(element, 'height', setting) !== 0

const isVisible = ({ style }: Setting): boolean => style.visibility === 'visible'

/** Text and HTML have parts with styles of their own, and a part can show itself inside a hidden whole. */
export function createShowCheck(styles: Styles, inkOf: (setting: PaintSetting) => Ink): ShowCheck {
  const hasInk = (setting: PaintSetting): boolean => {
    const { stroke, fill } = inkOf(setting)
    return stroke !== null || fill !== null
  }

  const somePart = (element: Element, setting: PaintSetting, shows: ShowCheck): boolean =>
    [...element.children].some((part) => {
      if (!canShow(part)) return false
      const { style } = styles.of(part, setting.style)
      return !isHidden(style) && shows(part, { ...setting, style })
    })

  const showsText: ShowCheck = (element, setting) =>
    (hasOwnText(element) && isVisible(setting) && hasInk(setting)) || somePart(element, setting, showsText)

  /** What HTML looks like is not worked out. Every part that is not hidden counts. */
  const showsHtml: ShowCheck = (element, setting) =>
    (hasOwnText(element) && isVisible(setting)) ||
    somePart(element, setting, (part, its) => isVisible(its) || showsHtml(part, its))

  return (element, setting) => {
    switch (element.localName) {
      case 'text':
      case 'flowRoot':
        return showsText(element, setting)
      case 'image':
        return isVisible(setting) && hrefOf(element) !== '' && hasSize(element, setting)
      case 'foreignObject':
        return hasSize(element, setting) && showsHtml(element, setting)
      default:
        // No browser shows an element it does not know. An empty one is a note that some program wrote for itself.
        return isVisible(setting) && (hasOwnText(element) || element.children.length > 0)
    }
  }
}
