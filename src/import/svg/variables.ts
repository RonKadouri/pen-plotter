import { findOutside } from './css'

/** The value of a custom property, with nothing left to replace in it. Undefined when it has none. */
export type LookUp = (name: string) => string | undefined

const USE = /var\(/i

/** Browsers have a limit too. Without one, a few variables that double each other fill the memory. */
const MAX_LENGTH = 10_000

export const isVariable = (name: string): boolean => name.startsWith('--')

export const usesVariables = (value: string): boolean => USE.test(value)

/** Replaces every `var()`. Undefined when a variable has no value and the text gives no fallback. */
export function substituteVariables(text: string, lookUp: LookUp): string | undefined {
  let result = ''
  let position = 0
  while (text.length + result.length <= MAX_LENGTH) {
    const start = text.slice(position).search(USE)
    if (start < 0) return result + text.slice(position)
    const open = text.indexOf('(', position + start) + 1
    const comma = findOutside(text, ',)', open)
    const close = findOutside(text, ')', open)
    const name = text.slice(open, comma).trim()
    const fallback = comma < close ? text.slice(comma + 1, close).trim() : undefined
    const value = lookUp(name) ?? (fallback === undefined ? undefined : substituteVariables(fallback, lookUp))
    if (value === undefined) return undefined
    result += text.slice(position, position + start) + value
    position = close + 1
  }
  return undefined
}

/**
 * The custom properties an element sees: its own, and those around it. Each is worked out when it is asked for,
 * because a file may set a thousand of them and use one.
 */
export function resolveVariables(declared: Readonly<Record<string, string>>, inherited: LookUp): LookUp {
  const results = new Map<string, string | undefined>()
  const lookUp: LookUp = (name) => {
    if (!Object.hasOwn(declared, name)) return inherited(name)
    if (!results.has(name)) {
      // Without a value until it is worked out, so variables that need each other end up with none.
      results.set(name, undefined)
      results.set(name, substituteVariables(declared[name], lookUp))
    }
    return results.get(name)
  }
  return lookUp
}
