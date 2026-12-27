import { parseDeclarations } from './css'
import type { PropertyName } from './properties'
import {
  browserValues,
  initialValue,
  isInherited,
  isPresentationAttribute,
  isPropertyName,
  isValidValue,
  PROPERTY_NAMES,
  resetValue,
} from './properties'
import type { Block, StyleProblem, Values } from './rules'
import { inComparableCase, readRules, toBlock } from './rules'
import type { LookUp } from './variables'
import { isVariable, resolveVariables, substituteVariables, usesVariables } from './variables'

/** Every property has a value, in lower case unless it holds an address. */
export type Style = Readonly<Record<PropertyName, string>> & {
  readonly variables: LookUp
}

export interface ComputedStyle {
  readonly style: Style
  /** Properties that were given a value that makes no sense, which was passed over. */
  readonly invalid: readonly PropertyName[]
}

export interface Styles {
  /** `parent` is the style around the element where it is drawn. Inside a `use` that is not its parent in the file. */
  readonly of: (element: Element, parent: Style) => ComputedStyle
  /** The style of an element where it stands in the file. For what is never drawn but only referred to. */
  readonly inPlace: (element: Element) => ComputedStyle
  /** What the style sheets contain that this importer cannot follow. */
  readonly problems: readonly StyleProblem[]
}

/** What an element says about itself, whatever surrounds it. */
interface Declared {
  /** What the browser sets on such an element. */
  readonly given: Partial<PropertyValues>
  readonly values: readonly (readonly [PropertyName, string])[]
  /** Its custom properties. Null when it sets none, as most do. */
  readonly variables: Values | null
  readonly invalid: readonly PropertyName[]
}

type PropertyValues = Record<PropertyName, string>

const INITIAL_VALUES = Object.fromEntries(PROPERTY_NAMES.map((name) => [name, initialValue(name)])) as PropertyValues

export const INITIAL_STYLE: Style = { ...INITIAL_VALUES, variables: () => undefined }

const NOT_INHERITED: Values = Object.fromEntries(
  PROPERTY_NAMES.filter((name) => !isInherited(name)).map((name) => [name, initialValue(name)]),
)

const attributeBlock = (element: Element): Block =>
  toBlock(
    element
      .getAttributeNames()
      .filter(isPresentationAttribute)
      .map((name) => ({ name, value: element.getAttribute(name)?.trim() ?? '', isImportant: false }))
      .filter(({ value }) => value !== ''),
  )

/** Later layers win: attributes, style sheets, the `style` attribute, and then what is marked important. */
function declare(element: Element, rules: readonly Block[]): Declared {
  const attributes = attributeBlock(element)
  const inline = toBlock(parseDeclarations(element.getAttribute('style') ?? ''))
  const layers = [attributes, ...rules, inline]
  const values: Record<string, string> = {}
  for (const { normal } of layers) Object.assign(values, normal)
  for (const { important } of layers) Object.assign(values, important)
  const entries = Object.entries(values)
  const variables = entries.filter(([name]) => isVariable(name))
  return {
    given: browserValues(element),
    values: entries.flatMap(([name, value]) => (isPropertyName(name) ? [[name, value] as const] : [])),
    variables: variables.length > 0 ? Object.fromEntries(variables) : null,
    invalid: layers.flatMap(({ invalid }) => invalid),
  }
}

/** For properties that are inherited these mean `inherit`, and for all others `initial`. */
const UNSET = /^(?:unset|revert)$/

const isTakenFromParent = (name: PropertyName, value: string): boolean =>
  value === 'inherit' || (name === 'color' && value === 'currentcolor') || (UNSET.test(value) && isInherited(name))

const isReset = (value: string): boolean => value === 'initial' || UNSET.test(value)

/** What a declaration comes down to on an element with this parent. Null when it makes no sense. */
function resolve(name: PropertyName, written: string, parent: Style, variables: LookUp, given: Partial<PropertyValues>): string | null {
  const isPlain = !usesVariables(written)
  const value = isPlain ? written : inComparableCase(substituteVariables(written, variables) ?? '')
  if (!isPlain && !isValidValue(name, value)) return null
  if (value === 'revert' && given[name] !== undefined) return given[name]
  // Empty for a size or a transform that the parent has as an attribute, if at all. That cannot be passed on.
  if (isTakenFromParent(name, value)) return parent[name] || null
  return isReset(value) ? resetValue(name) : value
}

function compute(declared: Declared, parent: Style): ComputedStyle {
  const variables = declared.variables ? resolveVariables(declared.variables, parent.variables) : parent.variables
  const style: PropertyValues = { ...parent, ...NOT_INHERITED, ...declared.given }
  const meaningless: PropertyName[] = []
  for (const [name, written] of declared.values) {
    const value = resolve(name, written, parent, variables, declared.given)
    if (value === null) meaningless.push(name)
    else if (value !== 'revert-layer') style[name] = value
  }
  return { style: { ...style, variables }, invalid: [...declared.invalid, ...meaningless] }
}

/** Thousands of rules for thousands of elements multiply. This many tries take a few seconds. */
const MOST_TRIES = 10_000_000

/** Reads all style sheets under `root`, ready to say what each element looks like. */
export function createStyles(root: Element, mostTries: number = MOST_TRIES): Styles {
  const rules = readRules(root, mostTries)
  // An element that is used many times says the same about itself every time.
  const cache = new Map<Element, Declared>()

  const declaredBy = (element: Element): Declared => {
    const cached = cache.get(element)
    if (cached) return cached
    const declared = declare(element, rules.matching(element))
    cache.set(element, declared)
    return declared
  }

  const places = new Map<Element, ComputedStyle>()
  const inPlace = (element: Element): ComputedStyle => {
    const known = places.get(element)
    if (known) return known
    const parent = element.parentElement
    const computed = compute(declaredBy(element), parent ? inPlace(parent).style : INITIAL_STYLE)
    places.set(element, computed)
    return computed
  }

  return { of: (element, parent) => compute(declaredBy(element), parent), inPlace, problems: rules.problems }
}
