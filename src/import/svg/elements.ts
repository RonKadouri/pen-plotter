import { XHTML_NAMESPACE } from './namespaces'
import { isShape } from './shapes'

/** Elements that show nothing where they stand. What they hold is drawn only where a `use` asks for it. */
const NEVER_SHOWN = new Set([
  ...['title', 'desc', 'metadata', 'style', 'script', 'defs', 'view', 'cursor', 'discard', 'handler', 'listener'],
  ...['clipPath', 'mask', 'marker', 'filter', 'pattern', 'linearGradient', 'radialGradient', 'stop'],
  ...['hatch', 'meshgradient', 'solidcolor', 'solidColor', 'color-profile', 'font', 'font-face'],
])

const ANIMATIONS = new Set(['animate', 'animateColor', 'animateMotion', 'animateTransform', 'set'])

/** Elements that this importer follows or draws. */
const CONTAINERS = new Set(['g', 'a', 'svg', 'use', 'switch'])

export const isAnimation = ({ localName }: Element): boolean => ANIMATIONS.has(localName)

/** `requiredExtensions` names what a program must know to show the element. HTML and MathML are all browsers know. */
const KNOWN_EXTENSIONS = new Set([XHTML_NAMESPACE, 'http://www.w3.org/1998/Math/MathML'])

function hasExtensions(element: Element): boolean {
  const required = element.getAttribute('requiredExtensions')
  return required === null || required.split(/\s+/).every((name) => KNOWN_EXTENSIONS.has(name))
}

/** False for elements that show nothing in any browser. */
export const canShow = (element: Element): boolean =>
  !NEVER_SHOWN.has(element.localName) && !isAnimation(element) && hasExtensions(element)

/** There is no user to ask, so a file in several languages is read in the one the web uses most. */
const LANGUAGE = /^\s*en(?:-|\s*$)/i

function isInLanguage(element: Element): boolean {
  const languages = element.getAttribute('systemLanguage')
  return languages === null || languages.split(',').some((language) => LANGUAGE.test(language))
}

const isDrawable = (element: Element): boolean => CONTAINERS.has(element.localName) || isShape(element)

/** The one child of a `switch` to go on with: the first that can be drawn, in the right language if possible. */
export const chooseChild = (children: readonly Element[]): Element | undefined =>
  children.find((child) => isDrawable(child) && isInLanguage(child)) ?? children.find(isDrawable) ?? children[0]
