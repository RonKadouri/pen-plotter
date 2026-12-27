import type { ImportWarning } from '../../core/types'

export type WarningCode =
  | 'unsupported-element'
  | 'unsupported-attribute'
  | 'unsupported-css'
  | 'invisible'
  | 'background'
  | 'gradient'
  | 'white-area'
  | 'white-line'
  | 'off-page'
  | 'bad-path'
  | 'bad-value'
  | 'missing-reference'
  | 'external-reference'

/** `detail` is the element, attribute or rule the warning is about. */
export type Warn = (code: WarningCode, detail: string) => void

export interface WarningTally {
  readonly warn: Warn
  /** One entry for each code and detail, in the order they first came up. */
  readonly list: () => readonly ImportWarning[]
}

export function createWarningTally(): WarningTally {
  const entries = new Map<string, ImportWarning>()
  return {
    warn: (code, detail) => {
      const key = `${code} ${detail}`
      entries.set(key, { code, detail, count: (entries.get(key)?.count ?? 0) + 1 })
    },
    list: () => [...entries.values()],
  }
}
