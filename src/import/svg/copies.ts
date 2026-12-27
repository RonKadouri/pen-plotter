import { ImportError } from './errors'

/**
 * What a `use` draws is a copy with nothing around it. A style rule for `.layer path` does not reach a path that
 * was copied without its layer, and `:first-child` holds for whatever was copied.
 */
export interface Copies {
  /** The copy of an element for one more use. It is the same one every time, because all copies look alike. */
  readonly of: (target: Element) => Element
  /** The element of the file that an element of a copy was made from. Elements of the file lead to themselves. */
  readonly originalOf: (element: Element) => Element
}

export interface CopyLimits {
  /** Elements in all copies together. */
  readonly elements: number
  /** What all uses together repeat, in characters. */
  readonly characters: number
}

interface Copy {
  readonly element: Element
  readonly characters: number
}

const withContent = (element: Element): readonly Element[] => [element, ...element.querySelectorAll('*')]

/** An element without attributes takes about as long to look at as this many characters of path data to read. */
const CHARACTERS_PER_ELEMENT = 20

const lengthOfAttributes = (element: Element): number =>
  element.getAttributeNames().reduce((sum, name) => sum + (element.getAttribute(name)?.length ?? 0), 0)

/** How much there is to go through in a target and all the elements it consists of, in characters. */
const effortFor = (target: Element, elements: readonly Element[]): number =>
  elements.reduce(
    (sum, element) => sum + CHARACTERS_PER_ELEMENT + lengthOfAttributes(element),
    target.textContent?.length ?? 0,
  )

export function createCopies(limits: CopyLimits): Copies {
  const copies = new Map<Element, Copy>()
  const originals = new Map<Element, Element>()
  let repeated = 0

  const keepWithin = (amount: number, limit: number): void => {
    if (amount > limit) throw new ImportError('too-complex', 'The drawing repeats too many of its own parts.')
  }

  const makeCopy = (target: Element): Copy => {
    const elements = withContent(target)
    keepWithin(originals.size + elements.length, limits.elements)
    const element = target.cloneNode(true) as Element
    // Selectors that count children need a parent to count in.
    target.ownerDocument.createDocumentFragment().append(element)
    withContent(element).forEach((part, index) => originals.set(part, elements[index]))
    const copy = { element, characters: effortFor(target, elements) }
    copies.set(target, copy)
    return copy
  }

  return {
    of: (target) => {
      const { element, characters } = copies.get(target) ?? makeCopy(target)
      repeated += characters
      keepWithin(repeated, limits.characters)
      return element
    },
    originalOf: (element) => originals.get(element) ?? element,
  }
}
