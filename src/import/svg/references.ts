import { XLINK_NAMESPACE } from './namespaces'

/** The address an element points to. Empty when it has none. */
export function hrefOf(element: Element): string {
  const href =
    element.getAttribute('href') ??
    element.getAttributeNS(XLINK_NAMESPACE, 'href') ??
    // For files that declare the prefix with a slightly wrong address.
    element.getAttribute('xlink:href')
  return href?.trim() ?? ''
}

function decode(text: string): string {
  try {
    return decodeURIComponent(text)
  } catch {
    // A percent sign that escapes nothing is part of the name.
    return text
  }
}

/** The element an address such as `#logo` points to, or why there is none. */
export function followReference(root: Element, href: string): Element | 'missing' | 'external' {
  if (href !== '' && !href.startsWith('#')) return 'external'
  const id = href.slice(1)
  return root.ownerDocument.getElementById(id) ?? root.ownerDocument.getElementById(decode(id)) ?? 'missing'
}
