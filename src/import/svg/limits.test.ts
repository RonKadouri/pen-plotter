// @vitest-environment jsdom
import { describe, expect, test } from 'vitest'
import { parseSvgDocument } from './document'
import { importSvg } from './importSvg'
import { createStyles } from './style'
import { svg, warnings } from './testkit'
import { drawDocument, LIMITS } from './walk'

const NO_LIMITS = { shapes: Infinity, pieces: Infinity, visits: Infinity, repeats: Infinity, depth: Infinity }

/** How many shapes come out. Limits that are not given do not apply. */
function countShapes(text: string, limits: Partial<typeof LIMITS>): number {
  const root = parseSvgDocument(text)
  return drawDocument(root, createStyles(root), () => {}, { ...NO_LIMITS, ...limits }).length
}

/** Groups that each use the one before ten times over, so every level has ten times as many elements. */
function bomb(levels: number, content: string): string {
  const groups = Array.from({ length: levels }, (_, level) => {
    const uses = `<use href="#g${level}"/>`.repeat(10)
    return `<g id="g${level + 1}">${uses}</g>`
  })
  return svg('', `<defs><g id="g0">${content}</g>${groups.join('')}</defs><use href="#g${levels}"/>`)
}

const SHAPE = '<path d="M0 0h1v1z"/>'
const TOO_COMPLEX = expect.objectContaining({ name: 'ImportError', code: 'too-complex' })

describe('files that grow out of all proportion', () => {
  test('the limits are the ones that were agreed', () => {
    expect(LIMITS).toEqual({
      shapes: 200_000,
      pieces: 5_000_000,
      visits: 1_000_000,
      repeats: 50_000_000,
      depth: 500,
    })
  })

  test('shapes are counted where they are drawn, however few stand in the file', () => {
    expect(countShapes(bomb(3, SHAPE), { shapes: 1000 })).toBe(1000)
    expect(() => countShapes(bomb(3, SHAPE), { shapes: 999 })).toThrow(TOO_COMPLEX)
    expect(() => countShapes(bomb(30, SHAPE), { shapes: 1000 })).toThrow(TOO_COMPLEX)
  })

  test('so are the lines and curves in them, because a few shapes can hold millions', () => {
    const long = `<path stroke="red" stroke-linecap="round" d="M0 0${'h1v1'.repeat(50)}M5 5z"/>`
    expect(countShapes(bomb(1, long), { pieces: 1020 })).toBe(10)
    expect(() => countShapes(bomb(1, long), { pieces: 1019 })).toThrow(TOO_COMPLEX)
  })

  test('elements that draw nothing are counted too', () => {
    expect(() => countShapes(bomb(30, ''), { visits: 5000 })).toThrow(TOO_COMPLEX)
  })

  test('so is what is copied for a `use` and then not shown', () => {
    const hidden = `<g display="none">${SHAPE.repeat(100)}</g>`
    const nested = Array.from({ length: 20 }).reduce<string>((inner, _, level) => `<g id="n${level}">${inner}</g>`, hidden)
    const uses = Array.from({ length: 20 }, (_, level) => `<use href="#n${level}"/>`)
    const text = svg('', `<defs>${nested}</defs>${uses.join('')}`)
    expect(countShapes(text, { visits: 5000 })).toBe(0)
    expect(() => countShapes(text, { visits: 1000 })).toThrow(TOO_COMPLEX)
  })

  test.each([
    ['a long path that cannot be seen', `<path fill="none" d="M0 0${'h1'.repeat(500)}"/>`],
    ['a long text without a word in it', `<text>${' '.repeat(1000)}</text>`],
    ['a text of many empty parts', `<text>${'<tspan/>'.repeat(50)}</text>`],
  ])('%s takes time wherever it is used', (_, content) => {
    expect(countShapes(bomb(1, content), { repeats: 30_000 })).toBe(0)
    expect(() => countShapes(bomb(1, content), { repeats: 10_000 })).toThrow(TOO_COMPLEX)
  })

  test('rules that have to be tried on every element take time, whether they match or not', () => {
    const rules = '.a path{fill:red}'.repeat(100)
    const root = parseSvgDocument(svg('', `<style>${rules}</style>${SHAPE.repeat(100)}`))
    const countWith = (mostTries: number): number =>
      drawDocument(root, createStyles(root, mostTries), () => {}, NO_LIMITS).length
    expect(countWith(10_000)).toBe(100)
    expect(() => countWith(9_999)).toThrow(TOO_COMPLEX)
  })

  test('a value without end is refused where everything inside a group would read it again', () => {
    const group = (dashes: number): string => `<g stroke-dasharray="${'1 '.repeat(dashes)}"><g stroke="red">${SHAPE}</g></g>`
    expect(warnings(importSvg(svg('', group(500)), 'test'))).toEqual(['unsupported-attribute stroke-dasharray 1'])
    expect(warnings(importSvg(svg('', group(5000)), 'test'))).toEqual(['bad-value stroke-dasharray 1'])
  })

  test('elements inside each other without end do not use up the memory for calls', () => {
    const nested = (depth: number): string => svg('', `${'<g>'.repeat(depth)}${SHAPE}${'</g>'.repeat(depth)}`)
    expect(countShapes(nested(100), { depth: 100 })).toBe(1)
    expect(() => countShapes(nested(101), { depth: 100 })).toThrow(TOO_COMPLEX)
    expect(importSvg(nested(LIMITS.depth), 'test').shapes).toHaveLength(1)
  })
})

describe('speed', () => {
  test('5,000 lines with classes take well under two seconds', () => {
    const lines = Array.from(
      { length: 5000 },
      (_, index) => `<line class="c${index % 20}" x1="${index}" y1="0" x2="${index}" y2="100"/>`,
    )
    const rules = Array.from({ length: 20 }, (_, index) => `.c${index}{stroke:#00${index % 10}}`)
    const text = svg('viewBox="0 0 5000 100"', `<style>${rules.join('')}</style>${lines.join('')}`)
    const start = performance.now()
    const { shapes } = importSvg(text, 'test')
    expect(shapes).toHaveLength(5000)
    expect(performance.now() - start).toBeLessThan(2000)
  })

  test('so do 2,000 gradients of which each takes its stops from the next', () => {
    const chain = Array.from(
      { length: 2000 },
      (_, index) => `<linearGradient id="g${index}" href="#g${index + 1}"/><path fill="url(#g${index})" d="M0 0h1v1z"/>`,
    )
    const last = `<linearGradient id="g2000">${'<stop stop-color="white"/>'.repeat(2000)}</linearGradient>`
    const start = performance.now()
    expect(importSvg(svg('', chain.join('') + last), 'test').shapes).toHaveLength(2000)
    expect(performance.now() - start).toBeLessThan(2000)
  })

  test('so does one path of 100,000 pieces', () => {
    const pieces = Array.from({ length: 50_000 }, (_, index) => `l${index % 7}.5-${index % 5}.25c1 1 2-1 3 .5`)
    const start = performance.now()
    const { shapes } = importSvg(svg('', `<path d="M0 0${pieces.join('')}"/>`), 'test')
    expect(shapes[0].subPaths[0].segments).toHaveLength(100_000)
    expect(performance.now() - start).toBeLessThan(2000)
  })
})
