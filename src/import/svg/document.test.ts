// @vitest-environment jsdom
import { describe, expect, test } from 'vitest'
import { parseSvgDocument } from './document'
import type { ImportErrorCode } from './errors'
import { ImportError } from './errors'
import { SVG_NAMESPACE, XLINK_NAMESPACE } from './namespaces'

function codeOf(text: string): ImportErrorCode | 'no error' {
  try {
    parseSvgDocument(text)
    return 'no error'
  } catch (error) {
    if (error instanceof ImportError) return error.code
    throw error
  }
}

describe('parseSvgDocument', () => {
  test('returns the root element', () => {
    const root = parseSvgDocument(`<svg xmlns="${SVG_NAMESPACE}" width="10"/>`)
    expect(root.localName).toBe('svg')
    expect(root.getAttribute('width')).toBe('10')
  })

  test('accepts a root without a namespace, and one with a prefix', () => {
    expect(parseSvgDocument('<svg><g/></svg>').children).toHaveLength(1)
    expect(parseSvgDocument(`<svg:svg xmlns:svg="${SVG_NAMESPACE}"/>`).localName).toBe('svg')
  })

  test('puts up with a byte order mark and blank lines at the top', () => {
    expect(codeOf('\uFEFF<?xml version="1.0"?><svg/>')).toBe('no error')
    expect(codeOf('\n\n  <?xml version="1.0"?>\n<svg/>')).toBe('no error')
  })

  test.each(['', 'hello', '<svg><g></svg>', '<svg width=10/>', '<svg/><svg/>', '<svg><path d="M0 0" d="M1 1"/></svg>'])(
    'refuses %j as broken XML',
    (text) => {
      expect(codeOf(text)).toBe('bad-xml')
    },
  )

  test.each(['<html><body/></html>', '<drawing/>', `<g xmlns="${SVG_NAMESPACE}"/>`])('refuses %s as not an SVG', (text) => {
    expect(codeOf(text)).toBe('not-svg')
  })

  test('refuses a text of more than 60 million characters', () => {
    expect(codeOf('<svg/>'.padEnd(60_000_001))).toBe('too-large')
  })

  test('says what is wrong in a plain sentence', () => {
    expect(() => parseSvgDocument('<svg>')).toThrow('The file is not valid XML, so it cannot be read.')
    expect(new ImportError('not-svg', 'text').name).toBe('ImportError')
  })
})

describe('a missing xlink declaration', () => {
  const hrefOf = (text: string): string | null =>
    parseSvgDocument(text).querySelector('use')?.getAttributeNS(XLINK_NAMESPACE, 'href') ?? null

  test('is added', () => {
    expect(hrefOf(`<svg xmlns="${SVG_NAMESPACE}"><use xlink:href="#a"/></svg>`)).toBe('#a')
    expect(hrefOf('<svg><use xlink:href="#a"/></svg>')).toBe('#a')
  })

  test('is added to the root element and not to something before it that looks like one', () => {
    const text = `<?xml version="1.0"?>
      <!-- <svg> don't look here -->
      <!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd" [
        <!-- it's a ] trap -->
        <!ENTITY trap "<svg>]>">
      ]>
      <svg:svg xmlns:svg="${SVG_NAMESPACE}"><svg:use xlink:href="#b"/></svg:svg>`
    const root = parseSvgDocument(text)
    expect(root.getElementsByTagNameNS(SVG_NAMESPACE, 'use')[0].getAttributeNS(XLINK_NAMESPACE, 'href')).toBe('#b')
  })

  test('does not hide other mistakes', () => {
    expect(codeOf('<svg><use xlink:href="#a"></svg>')).toBe('bad-xml')
    expect(codeOf('<svg><use other:href="#a"/></svg>')).toBe('bad-xml')
  })

  test('gives up at once on a damaged file, however many comments it starts with', () => {
    const comments = '<!-- one - two -->'.repeat(1000)
    expect(codeOf(`<!DOCTYPE svg [${comments}<svg><use xlink:href="#a"/></svg>`)).toBe('bad-xml')
    expect(codeOf(`${comments}<use xlink:href="#a">`)).toBe('bad-xml')
  })
})
