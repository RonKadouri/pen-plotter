type Store = Pick<Storage, 'getItem' | 'setItem'> & Partial<Pick<Storage, 'removeItem'>>
/** A function, because reading `window.localStorage` itself can be refused. */
export type OpenStore = () => Store

export const openBrowserStore: OpenStore = () => window.localStorage

/** Null when there is nothing, and when the browser keeps nothing for this site, which is the same as a first visit. */
export function readKept(key: string, open: OpenStore): string | null {
  try {
    return open().getItem(key)
  } catch {
    return null
  }
}

/** Null when the text is not JSON at all. */
export function parseKept(text: string | null): unknown {
  try {
    return text === null ? null : JSON.parse(text)
  } catch {
    return null
  }
}

/** False when the browser refuses. */
export function writeKept(key: string, text: string, open: OpenStore): boolean {
  try {
    open().setItem(key, text)
    return true
  } catch {
    return false
  }
}

export function forgetKept(key: string, open: OpenStore): void {
  try {
    open().removeItem?.(key)
  } catch {
    // A browser that keeps nothing has nothing to forget.
  }
}
