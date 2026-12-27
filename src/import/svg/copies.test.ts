// @vitest-environment jsdom
import { describe, expect, test } from 'vitest'
import { createCopies } from './copies'
import { parseSvgDocument } from './document'
import { SVG_NAMESPACE } from './namespaces'

const root = parseSvgDocument(`<svg xmlns="${SVG_NAMESPACE}">
  <g class="layer"><path/><g id="a"><path id="b"/><use href="#b"/></g></g>
</svg>`)
const target = root.querySelector('#a') as Element
const ENOUGH = { elements: 10, characters: 1000 }

describe('createCopies', () => {
  test('a copy has the same content but nothing around it', () => {
    const copy = createCopies(ENOUGH).of(target)
    expect(copy).not.toBe(target)
    expect(copy.isEqualNode(target)).toBe(true)
    expect(copy.parentElement).toBeNull()
    expect(copy.matches(':first-child:last-child')).toBe(true)
    expect(copy.querySelector('path')?.matches('g > path')).toBe(true)
    expect(copy.querySelector('path')?.matches('.layer path')).toBe(false)
    expect(target.parentElement).not.toBeNull()
  })

  test('every element of a copy leads back to the one it was made from', () => {
    const copies = createCopies(ENOUGH)
    const copy = copies.of(target)
    expect(copies.originalOf(copy)).toBe(target)
    expect(copies.originalOf(copy.querySelector('use') as Element)).toBe(root.querySelector('use'))
    expect(copies.originalOf(root)).toBe(root)
  })

  test('the same element is only copied once', () => {
    const copies = createCopies({ ...ENOUGH, elements: 3 })
    expect(copies.of(target)).toBe(copies.of(target))
  })

  const TOO_COMPLEX = expect.objectContaining({ name: 'ImportError', code: 'too-complex' })

  test('there is a limit to how much is copied in all', () => {
    const copies = createCopies({ ...ENOUGH, elements: 3 })
    copies.of(target)
    expect(() => copies.of(root.querySelector('#b') as Element)).toThrow(TOO_COMPLEX)
  })

  test('and one to how much is repeated, although every use gets the same copy', () => {
    // Three elements, which count for 20 each, and `a`, `b` and `#b` in their attributes.
    const copies = createCopies({ ...ENOUGH, characters: 130 })
    copies.of(target)
    copies.of(target)
    expect(() => copies.of(target)).toThrow(TOO_COMPLEX)
  })
})
