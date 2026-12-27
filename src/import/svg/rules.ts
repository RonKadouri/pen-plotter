import type { Declaration, StyleRule } from './css'
import { judgeMedia, parseStyleSheet, splitOutside } from './css'
import { ImportError } from './errors'
import { SVG_NAMESPACE, XHTML_NAMESPACE } from './namespaces'
import type { PropertyName } from './properties'
import { isPropertyName, isValidValue } from './properties'
import { ANY_BUCKET, bucketKey, specificity } from './selectors'
import { isVariable, usesVariables } from './variables'
import type { WarningCode } from './warnings'

/** Property names, custom ones included, and what they were set to. */
export type Values = Readonly<Record<string, string>>

/** The declarations of one rule, attribute list or `style` attribute, without the ones that make no sense. */
export interface Block {
  readonly normal: Values
  readonly important: Values
  readonly invalid: readonly PropertyName[]
}

export interface StyleProblem {
  readonly code: WarningCode
  readonly detail: string
}

export interface RuleBook {
  /** The blocks of all rules that match, the ones that win last. */
  readonly matching: (element: Element) => readonly Block[]
  /** What the style sheets contain that this importer cannot follow. */
  readonly problems: readonly StyleProblem[]
}

interface Rule {
  readonly selector: string
  readonly block: Block
}

interface RankedRule extends Rule {
  /** Place in the order of precedence. The highest wins. */
  readonly rank: number
}

const CASE_MATTERS = /url\(|var\(/i
/**
 * The properties that others stand for, at least as far as a pen is concerned. The names with a prefix are from the
 * time when these properties were new. Browsers still know them.
 */
const STANDS_FOR: ReadonlyMap<string, readonly string[]> = new Map([
  ['marker', ['marker-start', 'marker-mid', 'marker-end']],
  ['background-color', ['background']],
  ['offset', ['offset-path']],
  ['mask-image', ['mask']],
  ['-webkit-mask', ['mask']],
  ['-webkit-mask-image', ['mask']],
  ['-webkit-clip-path', ['clip-path']],
  ['-webkit-filter', ['filter']],
  ['-webkit-opacity', ['opacity']],
  ['-webkit-transform', ['transform']],
  ['-webkit-transform-origin', ['transform-origin']],
])

/** Keywords and colours may be written in any case. Addresses and variable names may not. */
export const inComparableCase = (value: string): string => (CASE_MATTERS.test(value) ? value : value.toLowerCase())

const expand = (declaration: Declaration): readonly Declaration[] =>
  STANDS_FOR.get(declaration.name)?.map((name) => ({ ...declaration, name })) ?? [declaration]

export function toBlock(declarations: readonly Declaration[]): Block {
  const normal: Record<string, string> = {}
  const important: Record<string, string> = {}
  const invalid: PropertyName[] = []
  for (const { name, value: written, isImportant } of declarations.flatMap(expand)) {
    const target = isImportant ? important : normal
    const value = inComparableCase(written)
    if (isVariable(name)) target[name] = written
    else if (!isPropertyName(name)) continue
    // A value with a variable in it cannot be judged until the variable is known.
    else if (usesVariables(value) || isValidValue(name, value)) target[name] = value
    else invalid.push(name)
  }
  return { normal, important, invalid }
}

const isEmpty = ({ normal, important, invalid }: Block): boolean =>
  invalid.length === 0 && Object.keys(normal).length === 0 && Object.keys(important).length === 0

function sheetElements(root: Element): readonly Element[] {
  const namespaces = new Set([root.namespaceURI, SVG_NAMESPACE, XHTML_NAMESPACE])
  return [...root.querySelectorAll('style')].filter((element) => {
    const isCss = /^\s*(?:text\/css\s*)?$/i.test(element.getAttribute('type') ?? '')
    const applies = judgeMedia(element.getAttribute('media') ?? '') === 'holds'
    return isCss && applies && namespaces.has(element.namespaceURI)
  })
}

function isKnownSelector(selector: string, root: Element): boolean {
  try {
    root.matches(selector)
    return true
  } catch {
    // The DOM has no way to ask whether it understands a selector except to try it.
    return false
  }
}

/** Splits selector lists and puts the parts in order: by weight, and by place in the file where that is equal. */
const rank = (rules: readonly Rule[]): readonly RankedRule[] =>
  rules
    .flatMap(({ selector, block }) =>
      splitOutside(selector, ',').map((part) => ({ selector: part.trim(), block, weight: specificity(part) })),
    )
    .toSorted((one, other) => one.weight - other.weight)
    .map(({ selector, block }, index) => ({ selector, block, rank: index }))

/** Every element is only tried against the rules that name its id, its classes or its tag. */
function sortIntoBuckets(rules: readonly RankedRule[]): ReadonlyMap<string, readonly RankedRule[]> {
  const buckets = new Map<string, RankedRule[]>()
  for (const rule of rules) {
    const key = bucketKey(rule.selector)
    const bucket = buckets.get(key)
    if (bucket) bucket.push(rule)
    else buckets.set(key, [rule])
  }
  return buckets
}

function bucketsOf(element: Element): readonly string[] {
  const classes = (element.getAttribute('class') ?? '').split(/\s+/).map((name) => `.${name}`)
  return [ANY_BUCKET, element.localName, `#${element.getAttribute('id') ?? ''}`, ...classes]
}

const LINKED_ABOVE = 'xml-stylesheet'

/** A style sheet in another file is named above the root element, or in an HTML `link` somewhere below it. */
function linkedSheets(root: Element): readonly string[] {
  const above = [...root.ownerDocument.childNodes].filter(({ nodeName }) => nodeName === LINKED_ABOVE)
  const links = [...root.querySelectorAll('link[rel~="stylesheet"]')].filter(
    ({ namespaceURI }) => namespaceURI === XHTML_NAMESPACE,
  )
  return [...above.map(({ nodeName }) => nodeName), ...links.map(({ localName }) => localName)]
}

const OTHER_FILES = new Set(['@import', LINKED_ABOVE, 'link'])
const MAX_DETAIL_LENGTH = 60

const toProblem = (detail: string): StyleProblem => ({
  code: OTHER_FILES.has(detail) ? 'external-reference' : 'unsupported-css',
  detail: detail.slice(0, MAX_DETAIL_LENGTH),
})

const toRule = ({ selector, declarations }: StyleRule): Rule => ({ selector, block: toBlock(declarations) })

/** Reads every style sheet under `root`. `mostTries` limits how often a rule may be held against an element. */
export function readRules(root: Element, mostTries: number): RuleBook {
  const sheets = sheetElements(root).map((element) => parseStyleSheet(element.textContent ?? ''))
  const rules = sheets
    .flatMap((sheet) => sheet.rules.map(toRule))
    .filter(({ block }) => !isEmpty(block))
    .map((rule) => ({ ...rule, isKnown: isKnownSelector(rule.selector, root) }))
  const buckets = sortIntoBuckets(rank(rules.filter(({ isKnown }) => isKnown)))
  const unknownSelectors = rules.filter(({ isKnown }) => !isKnown).map(({ selector }) => selector)

  let tries = 0
  return {
    matching: (element) => {
      if (buckets.size === 0) return []
      const candidates = bucketsOf(element).flatMap((key) => buckets.get(key) ?? [])
      tries += candidates.length
      if (tries > mostTries) throw new ImportError('too-complex', 'The drawing has too many style rules for its many elements.')
      return candidates
        .filter(({ selector }) => element.matches(selector))
        .toSorted((one, other) => one.rank - other.rank)
        .map(({ block }) => block)
    },
    problems: [
      ...linkedSheets(root),
      ...sheets.flatMap(({ unsupported }) => unsupported),
      ...unknownSelectors,
    ].map(toProblem),
  }
}
