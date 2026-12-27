// @vitest-environment jsdom
import { describe, expect, test } from 'vitest'
import { parseSvgDocument } from './document'
import { SVG_NAMESPACE, XLINK_NAMESPACE } from './namespaces'
import { followReference, hrefOf } from './references'

const root = parseSvgDocument(`<svg xmlns="${SVG_NAMESPACE}" xmlns:xlink="${XLINK_NAMESPACE}" xmlns:other="urn:other">
  <defs>
    <path id="a" d="M0 0"/>
    <path id="a" d="M9 9"/>
    <path id="with space"/>
    <path id="50%"/>
  </defs>
  <use href="#a"/>
  <use xlink:href=" #a "/>
  <use href="#a" xlink:href="#b"/>
  <use other:href="#a"/>
</svg>`)

describe('hrefOf', () => {
  test('reads the new and the old spelling, the new one first', () => {
    const uses = [...root.querySelectorAll('use')]
    expect(uses.map(hrefOf)).toEqual(['#a', '#a', '#a', ''])
  })
})

describe('followReference', () => {
  const idOf = (href: string): string | null => {
    const target = followReference(root, href)
    return typeof target === 'string' ? target : target.getAttribute('id')
  }

  test('finds an element by its id, the first one when several share it', () => {
    const target = followReference(root, '#a')
    expect(target).toBeInstanceOf(Element)
    expect((target as Element).getAttribute('d')).toBe('M0 0')
  })

  test('finds an id with special characters, escaped or not', () => {
    expect(idOf('#with space')).toBe('with space')
    expect(idOf('#with%20space')).toBe('with space')
    expect(idOf('#50%')).toBe('50%')
    expect(idOf('#50%25')).toBe('50%')
  })

  test.each(['', '#', '#nowhere', '#100%'])('%j leads nowhere', (href) => {
    expect(followReference(root, href)).toBe('missing')
  })

  test.each(['other.svg#a', 'https://example.com/x.svg#a', 'data:image/svg+xml,x'])('%s is outside the file', (href) => {
    expect(followReference(root, href)).toBe('external')
  })
})
