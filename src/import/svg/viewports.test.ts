// @vitest-environment jsdom
import { describe, expect, test } from 'vitest'
import { importSvg } from './importSvg'
import { boxOf, draw, outlines, svg, warnings } from './testkit'

const LONG = '<path fill="none" stroke="black" d="M-50 5H90"/>'
const BIG = '<rect x="-50" y="-50" width="200" height="200"/>'

describe('an svg inside the page', () => {
  test('cuts off what sticks out of it', () => {
    expect(outlines(draw(`<svg x="20" y="20" width="30" height="10">${LONG}</svg>`))).toEqual(['20,25 50,25'])
  })

  test.each(['hidden', 'auto', 'scroll', 'clip'])('does so with overflow: %s, as browsers do', (overflow) => {
    expect(boxOf(draw(`<svg x="20" y="20" width="30" height="10" overflow="${overflow}">${LONG}</svg>`))).toEqual([20, 25, 50, 25])
  })

  test('lets everything out with overflow: visible', () => {
    const drawing = draw(`<svg x="50" y="20" width="30" height="10" style="overflow:visible"><path stroke="red" d="M-9 5H40"/></svg>`)
    expect(boxOf(drawing)).toEqual([41, 25, 90, 25])
  })

  test.each([
    // What is around the inner page is only a group, which cuts nothing off.
    ['inherit', [10, 25, 90, 25]],
    ['visible visible', [10, 25, 90, 25]],
    ['unset', [10, 25, 90, 25]],
    ['visible clip', [10, 25, 90, 25]],
    ['clip visible', [20, 25, 50, 25]],
    ['visible hidden', [20, 25, 50, 25]],
    // Back to what the browser itself does with a page inside the page.
    ['revert', [20, 25, 50, 25]],
    ['revert-layer', [20, 25, 50, 25]],
  ])('reads overflow: %s as browsers do', (overflow, box) => {
    const line = '<path fill="none" stroke="black" d="M-10 5H70"/>'
    for (const written of [`overflow="${overflow}"`, `style="overflow:${overflow}"`]) {
      expect(boxOf(draw(`<g><svg x="20" y="20" width="30" height="10" ${written}>${line}</svg></g>`)), written).toEqual(box)
      expect(boxOf(draw(`<symbol id="s" ${written}>${line}</symbol><use href="#s" x="20" y="20" width="30" height="10"/>`)), written).toEqual(box)
    }
  })

  test('inherits its overflow from the page around it, if that is what it stands in', () => {
    const inner = '<svg width="30" height="10" overflow="inherit"><path fill="none" stroke="black" d="M-10 5H70"/></svg>'
    expect(boxOf(draw(`<svg x="20" y="20" width="60" height="10">${inner}</svg>`))).toEqual([20, 25, 50, 25])
    expect(boxOf(draw(`<svg x="20" y="20" width="60" height="10" overflow="visible">${inner}</svg>`))).toEqual([10, 25, 90, 25])
  })

  test('is measured by its own size and not by its view box', () => {
    const markup = `<svg x="20" y="20" width="40" height="10" viewBox="0 0 10 10">${LONG}</svg>`
    expect(outlines(draw(markup))).toEqual(['20,25 60,25'])
  })

  test('is cut off itself by the one around it', () => {
    const inner = `<svg x="10" width="30" height="30">${LONG}</svg>`
    expect(outlines(draw(`<svg x="20" y="20" width="25" height="30">${inner}</svg>`))).toEqual(['30,25 45,25'])
  })

  test('cuts along its own sides when it is turned', () => {
    const drawing = draw(`<g transform="translate(50 50) rotate(45)"><svg width="20" height="20">${BIG}</svg></g>`)
    const half = Math.sqrt(200)
    expect(boxOf(drawing)).toEqual([50 - half, 50, 50 + half, 50 + 2 * half].map((n) => Math.round(n * 1e4) / 1e4))
  })

  test('draws nothing, and says nothing, when all of it lies outside', () => {
    expect(draw(`<svg x="20" y="20" width="9" height="9"><path stroke="red" d="M20 0V9"/><path d="M50 50h9v9z"/></svg>`)).toMatchObject({ shapes: [], warnings: [] })
  })
})

describe('a symbol', () => {
  const symbol = (attributes: string): string => `<symbol id="s" ${attributes}>${LONG}</symbol>`

  test('cuts off what sticks out of the size it is used at', () => {
    expect(outlines(draw(`${symbol('')}<use href="#s" x="20" y="20" width="30" height="10"/>`))).toEqual(['20,25 50,25'])
    expect(boxOf(draw(`${symbol('viewBox="0 0 10 10"')}<use href="#s" x="20" y="20" width="10" height="10"/>`))).toEqual([20, 25, 30, 25])
  })

  test('goes by its own overflow, and not by that of the use', () => {
    const at = 'href="#s" x="52" y="20" width="30" height="10"'
    expect(boxOf(draw(`${symbol('overflow="visible"')}<use ${at}/>`))).toEqual([2, 25, 142, 25])
    expect(boxOf(draw(`${symbol('')}<use overflow="visible" ${at}/>`))).toEqual([52, 25, 82, 25])
  })
})

describe('a filled area that is cut off', () => {
  test('ends at the side of the viewport, where the pen draws its edge', () => {
    const { shapes } = draw(`<svg x="20" y="20" width="30" height="30"><rect x="10" y="10" width="90" height="10"/></svg>`)
    expect(shapes).toHaveLength(1)
    expect(shapes[0]).toMatchObject({ fill: 'nonzero', area: [{ closed: true }] })
    expect(outlines({ name: '', shapes, warnings: [] }).map((line) => line.replaceAll(/\.\d+/g, ''))).toEqual(['50,40 30,40 30,30 50,30', '50,30 50,40'])
  })

  test('draws nothing where it only touches the side from outside, as the next picture of a sheet does', () => {
    const tiles = '<rect width="24" height="24"/><rect x="48" width="24" height="24"/><path d="M24 24H48V40H24z"/>'
    for (const place of ['', 'transform="rotate(33 40 40)"', 'transform="scale(.7 1.3)"']) {
      expect(draw(`<g ${place}><svg x="10" y="8" width="24" height="24" viewBox="24 0 24 24">${tiles}</svg></g>`)).toMatchObject({ shapes: [] })
    }
    // A line has a width, half of which shows.
    expect(outlines(draw('<svg x="10" y="10" width="20" height="20"><path d="M20 0V20" stroke="black"/></svg>'))).toEqual(['30,10 30,30'])
  })

  test('draws no line across the mouth of a hole that ends on the side', () => {
    const comb = '<path fill-rule="evenodd" d="M5 5H15V30H5zM8 10H12V20H8z"/>'
    const lines = draw(`<svg x="10" y="10" width="20" height="20">${comb}</svg>`).shapes.flatMap(({ subPaths }) => subPaths)
    const along = lines.flatMap(({ start, segments, closed }) => {
      const points = [start, ...segments.map(({ to }) => to), ...(closed ? [start] : [])]
      return points.slice(1).flatMap(({ x, y }, i) => (Math.min(y, points[i].y) > 29.99 ? [[x, points[i].x].map(Math.round).toSorted()] : []))
    })
    expect(along.toSorted((a, b) => a[0] - b[0])).toEqual([[15, 18], [22, 25]])
  })

  test.each([
    ['a circle', 'width="80" height="60"', '<circle cx="50" cy="50" r="50"/>'],
    ['a very flat ellipse', 'width="80" height="4"', '<ellipse cx="60" cy="2" rx="60" ry="2"/>'],
  ])('draws nothing twice where %s runs into a side that does not cut it', (_, size, shape) => {
    const drawn = draw(`<svg x="10" y="10" ${size}>${shape}</svg>`).shapes.flatMap(({ subPaths }) => subPaths)
    const along = drawn.filter(({ start, segments }) => segments.length === 1 && segments[0].kind === 'line' && start.y === segments[0].to.y)
    // The circle is cut at the bottom, where its edge has to be drawn. Nothing cuts the ellipse at the top or the bottom.
    expect(along.filter(({ start }) => start.y < 69)).toEqual([])
  })

  test('has its edge on the side in one piece, whatever crosses the side there', () => {
    const drawing = draw(`<svg x="10" y="10" width="50" height="50"><path d="M-9 10H20V40H-9zM-9 20L20 21V30L-9 29z"/></svg>`)
    expect(outlines(drawing).filter((line) => /^10,\S+ 10,\S+$/.test(line))).toEqual(['10,50 10,20'])
  })

  test('stays whole, and closed, when it is exactly as large as the viewport', () => {
    expect(outlines(draw('<svg x="10" y="10" width="20" height="20"><rect width="20" height="20"/></svg>'))).toEqual(['10,10 30,10 30,30 10,30 Z'])
  })

  test('hides only what the viewport lets it hide', () => {
    const { shapes } = draw(`<rect width="90" height="90"/><svg x="20" y="20" width="30" height="30"><rect x="-90" y="-90" width="500" height="500" fill="white"/></svg>`)
    expect(shapes[1].cover).toBe('nonzero')
    expect(shapes[1].area?.flatMap(({ start, segments }) => [start, ...segments.map(({ to }) => to)]).map(({ x }) => Math.round(x)).toSorted()[0]).toBe(20)
  })

  test('is no background when only a part of the page is left of it', () => {
    const page = '<rect width="100" height="100" fill="white"/>'
    expect(warnings(draw(`<svg width="50" height="100">${page}</svg>${LONG}`))).toEqual(['white-area rect 1', 'off-page path 1'])
  })
})

describe('ink beyond the page', () => {
  test('is drawn and reported', () => {
    const drawing = draw(`${LONG}<circle cx="200" cy="0" r="5"/><path stroke="red" d="M0 0H100V100"/>`)
    expect(boxOf(drawing)).toEqual([-50, -5, 205, 100])
    expect(warnings(drawing)).toEqual(['off-page path 1', 'off-page circle 1'])
  })

  test('is no matter within a hundredth of the page, for a curve whose control points alone stick out, or when nothing shows there', () => {
    expect(warnings(draw(`<rect x="-.5" y="-.5" width="101" height="101" fill="none" stroke="red"/>
      <path stroke="red" fill="none" d="M10 20C10-5 90-5 90 20"/><g display="none">${LONG}</g>`))).toEqual([])
  })

  test('is what a drawing with overflow: visible asks for', () => {
    expect(warnings(importSvg(svg('width="100mm" height="100mm" viewBox="0 0 100 100" overflow="visible"', LONG), 'x'))).toEqual([])
  })

  test('is measured by the page and not by its view box, and moves with it', () => {
    const wide = 'width="200mm" height="100mm" viewBox="0 0 100 100"'
    expect(warnings(importSvg(svg(wide, '<path stroke="red" d="M-49 5H149"/>'), 'x'))).toEqual([])
    expect(warnings(importSvg(svg(`${wide} transform="rotate(90)"`, '<path stroke="red" d="M-49 5H149"/>'), 'x'))).toEqual([])
    expect(warnings(importSvg(svg(wide, '<path stroke="red" d="M-59 5H149"/>'), 'x'))).toEqual(['off-page path 1'])
  })
})
