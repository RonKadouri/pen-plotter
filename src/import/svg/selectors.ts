import { findOutside, splitOutside } from './css'

/** Matching itself is left to `element.matches`. This file only weighs selectors and sorts them. */
const ID_WEIGHT = 1_000_000
const CLASS_WEIGHT = 1000
const TYPE_WEIGHT = 1

/** A CSS name: letters of any alphabet, digits, dashes and escapes. */
const NAME = String.raw`(?:\\[\da-fA-F]{1,6}\s?|\\.|[\w\u0080-\uffff-])+`
const SIMPLE_SELECTOR = new RegExp(`(#|\\.|::?)?(${NAME})`, 'y')

/** Pseudo-classes that weigh as much as the heaviest selector inside them. */
const WEIGHED_BY_CONTENT = new Set(['is', 'not', 'has', 'matches', '-webkit-any', '-moz-any'])

/** What follows `of` in `:nth-child(2n of .a)`. */
const COUNTED_SELECTORS = /\sof\s([\s\S]*)$/i

const heaviest = (selectors: string): number => Math.max(0, ...splitOutside(selectors, ',').map(specificity))

function weigh(prefix: string | undefined, name: string, args: string): number {
  if (prefix === '#') return ID_WEIGHT
  if (prefix === '.') return CLASS_WEIGHT
  if (prefix !== ':') return TYPE_WEIGHT
  const pseudoClass = name.toLowerCase()
  if (pseudoClass === 'where') return 0
  if (WEIGHED_BY_CONTENT.has(pseudoClass)) return heaviest(args)
  return CLASS_WEIGHT + heaviest(COUNTED_SELECTORS.exec(args)?.[1] ?? '')
}

/** One number that orders selectors the way CSS does: ids, then classes, then tag names. */
export function specificity(selector: string): number {
  let total = 0
  let position = 0
  while (position < selector.length) {
    if (selector[position] === '[') {
      total += CLASS_WEIGHT
      position = findOutside(selector, ']', position + 1) + 1
      continue
    }
    SIMPLE_SELECTOR.lastIndex = position
    const match = SIMPLE_SELECTOR.exec(selector)
    if (!match) {
      position += 1
      continue
    }
    const start = position + match[0].length
    const end = selector[start] === '(' ? findOutside(selector, ')', start + 1) : start
    total += weigh(match[1], match[2], selector.slice(start + 1, end))
    position = end === start ? start : end + 1
  }
  return total
}

const ATTRIBUTE = /\[(?:[^\]"']|"[^"]*"|'[^']*')*\]/g
const INNERMOST_ARGUMENTS = /\([^()]*\)/g
const COMBINATOR = /[\s>+~]+/
const ID = new RegExp(`#${NAME}`)
const CLASS = new RegExp(`\\.${NAME}`)
const TYPE = new RegExp(`^${NAME}`)

export const ANY_BUCKET = '*'

function withoutArguments(selector: string): string {
  const shorter = selector.replace(INNERMOST_ARGUMENTS, '')
  return shorter === selector ? selector : withoutArguments(shorter)
}

/**
 * An id, class or tag that an element must have for the selector to match, so that most rules
 * never have to be tried on it. `*` when there is nothing simple to go by.
 */
export function bucketKey(selector: string): string {
  if (selector.includes('\\')) return ANY_BUCKET
  // The star keeps the place of an element that is described by nothing but an attribute, as in `g [data-guide]`.
  const target = withoutArguments(selector.replace(ATTRIBUTE, ANY_BUCKET)).trim().split(COMBINATOR).at(-1) ?? ''
  const match = ID.exec(target) ?? CLASS.exec(target) ?? TYPE.exec(target)
  return match ? match[0] : ANY_BUCKET
}
