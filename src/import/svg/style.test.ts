// @vitest-environment jsdom
import { describe, expect, test } from 'vitest'
import { createStyles } from './style'
import type { ComputedStyle, Styles } from './style'

const parse = (body: string, attributes = 'xmlns="http://www.w3.org/2000/svg"'): Element =>
  new DOMParser().parseFromString(`<svg ${attributes}>${body}</svg>`, 'image/svg+xml').documentElement

/** The computed style of the element with id `t`. */
function inspect(body: string, attributes?: string): ComputedStyle & Pick<Styles, 'problems'> {
  const root = parse(body, attributes)
  const styles = createStyles(root)
  const target = root.querySelector('#t')
  if (!target) throw new Error('the test needs an element with id t')
  return { ...styles.inPlace(target), problems: styles.problems }
}

const styleOf = (body: string, attributes?: string) => inspect(body, attributes).style

describe('cascade', () => {
  test('starts from black fill and no stroke', () => {
    expect(styleOf('<path id="t"/>')).toMatchObject({ fill: 'black', stroke: 'none', visibility: 'visible' })
  })

  test('reads presentation attributes in any case', () => {
    expect(styleOf('<path id="t" fill="NONE" stroke="#ABC"/>')).toMatchObject({ fill: 'none', stroke: '#abc' })
  })

  test('puts a style sheet above an attribute and an inline style above both', () => {
    const sheet = '<style>.a{fill:red;stroke:red}</style>'
    expect(styleOf(`${sheet}<path id="t" class="a" fill="blue" style="stroke:green"/>`)).toMatchObject({
      fill: 'red',
      stroke: 'green',
    })
  })

  test('prefers the more specific rule, then the later one', () => {
    const sheet = '<style>#t{fill:red} .a{fill:blue;stroke:blue} .a{stroke:green} path{stroke:gray}</style>'
    expect(styleOf(`${sheet}<path id="t" class="a"/>`)).toMatchObject({ fill: 'red', stroke: 'green' })
  })

  test('lets !important win over inline style, and an inline !important over that', () => {
    const sheet = '<style>.a{fill:red!important;stroke:red!important}</style>'
    expect(styleOf(`${sheet}<path id="t" class="a" style="fill:blue;stroke:blue!important"/>`)).toMatchObject({
      fill: 'red',
      stroke: 'blue',
    })
  })

  test('matches selectors against the place in the document', () => {
    const sheet = '<style>.p > path{fill:red} g g path{stroke:red} .p + path{fill:blue}</style>'
    expect(styleOf(`${sheet}<g><g class="p"><path id="t"/></g></g>`)).toMatchObject({ fill: 'red', stroke: 'red' })
    expect(styleOf(`${sheet}<g class="p"/><path id="t"/>`)).toMatchObject({ fill: 'blue' })
  })

  test('applies a rule for everything, as matplotlib writes it', () => {
    expect(styleOf('<style>*{stroke-linecap:round;fill:none}</style><g><path id="t"/></g>')).toMatchObject({
      'stroke-linecap': 'round',
      fill: 'none',
    })
  })

  test('gathers sheets from anywhere in the file, in order', () => {
    const body = '<defs><style><![CDATA[ .a{fill:red;stroke:red} ]]></style></defs><path id="t" class="a"/><style>.a{fill:blue}</style>'
    expect(styleOf(body)).toMatchObject({ fill: 'blue', stroke: 'red' })
  })

  test('ignores sheets for print and sheets in other languages', () => {
    const body = '<style media="print">path{fill:red}</style><style type="text/less">path{fill:red}</style><path id="t"/>'
    expect(styleOf(body)).toMatchObject({ fill: 'black' })
  })

  test('works in a file with no namespace', () => {
    expect(styleOf('<style>.a{fill:red}</style><path id="t" class="a"/>', '')).toMatchObject({ fill: 'red' })
  })
})

describe('inheritance', () => {
  test('passes paint and visibility down, but not opacity, display or effects', () => {
    const body = `<g fill="none" stroke="red" visibility="hidden" stroke-width="3"
      opacity="0.5" display="block" clip-path="url(#c)" style="transform:scale(2)"><path id="t"/></g>`
    expect(styleOf(body)).toMatchObject({
      fill: 'none',
      stroke: 'red',
      visibility: 'hidden',
      'stroke-width': '3',
      opacity: '1',
      display: 'inline',
      'clip-path': 'none',
      transform: '',
    })
  })

  test('understands inherit, initial and unset', () => {
    const body = `<g fill="red" stroke="red" opacity="0.5">
      <path id="t" fill="initial" stroke="unset" opacity="inherit"/></g>`
    expect(styleOf(body)).toMatchObject({ fill: 'black', stroke: 'red', opacity: '0.5' })
  })
})

test('currentColor as the colour itself is the colour around it', () => {
  expect(styleOf('<g color="red"><path id="t" color="currentColor" fill="currentColor"/></g>')).toMatchObject({
    color: 'red',
    fill: 'currentcolor',
  })
})

describe('values that make no sense', () => {
  test('are skipped in favour of the next best declaration, and reported', () => {
    const body = '<style>.a{fill:red}</style><path id="t" class="a" style="fill:bogus"/>'
    expect(inspect(body)).toMatchObject({ style: { fill: 'red' }, invalid: ['fill'] })
  })

  test('leave the inherited value in place', () => {
    const { style, invalid } = inspect('<g fill="none"><path id="t" fill="red;" stroke-width="-1" opacity="x"/></g>')
    expect(style).toMatchObject({ fill: 'none', 'stroke-width': '1', opacity: '1' })
    expect(invalid).toEqual(['fill', 'stroke-width', 'opacity'])
  })

  test('are nobody’s business in properties a pen does not use', () => {
    expect(inspect('<path id="t" stroke-linejoin="bogus" style="font-size:bogus;fill:"/>').invalid).toEqual([])
  })

  test('are reported for the elements a bad rule touches, and only those', () => {
    const sheet = '<style>.a{stroke:bogus} .b{fill:bogus}</style>'
    expect(inspect(`${sheet}<path id="t" class="a"/>`).invalid).toEqual(['stroke'])
  })
})

describe('custom properties', () => {
  test('are inherited and may be set on the root', () => {
    const body = '<style>:root{--ink:red}</style><g><path id="t" style="stroke:var(--ink)"/></g>'
    expect(styleOf(body)).toMatchObject({ stroke: 'red' })
  })

  test('use the fallback when they are not set, however deeply it is nested', () => {
    expect(styleOf('<path id="t" fill="var(--a, #1E1E1E)"/>')).toMatchObject({ fill: '#1e1e1e' })
    expect(styleOf('<path id="t" fill="var(--a, var(--b, rgb(1, 2, 3)))"/>')).toMatchObject({ fill: 'rgb(1, 2, 3)' })
    expect(styleOf('<path id="t" fill="rgb(var(--a, 1, 2, 3))"/>')).toMatchObject({ fill: 'rgb(1, 2, 3)' })
  })

  test('fall back to the inherited value when they lead nowhere', () => {
    const { style, invalid } = inspect('<g fill="none"><path id="t" fill="var(--missing)" stroke="var(--a, bogus)"/></g>')
    expect(style).toMatchObject({ fill: 'none', stroke: 'none' })
    expect(invalid).toEqual(['fill', 'stroke'])
  })

  test('that cannot be worked out count as not set', () => {
    const body = '<path id="t" style="--b:var(--a);fill:var(--b, teal);stroke:var(--b)"/>'
    expect(inspect(body)).toMatchObject({ style: { fill: 'teal', stroke: 'none' }, invalid: ['stroke'] })
  })

  test('are worked out where they are set, not where they are used', () => {
    const body = '<g style="--a:red;--b:var(--a)"><path id="t" style="--a:blue;fill:var(--b);stroke:var(--a)"/></g>'
    expect(styleOf(body)).toMatchObject({ fill: 'red', stroke: 'blue' })
  })

  test('that double in size over and over do not fill the memory', () => {
    const doubling = Array.from({ length: 40 }, (_, index) => `--v${index + 1}:var(--v${index})var(--v${index})`)
    const body = `<path id="t" style="--v0:x;${doubling.join(';')};fill:var(--v40)"/>`
    expect(inspect(body)).toMatchObject({ style: { fill: 'black' }, invalid: ['fill'] })
  })

  test('that refer to each other in a circle do not hang', () => {
    const body = '<path id="t" style="--a:var(--b);--b:var(--a)var(--a);fill:var(--a)"/>'
    expect(inspect(body)).toMatchObject({ style: { fill: 'black' }, invalid: ['fill'] })
  })
})

describe('properties with a twist', () => {
  test('marker stands for all three markers in CSS and means nothing as an attribute', () => {
    expect(styleOf('<path id="t" style="marker:url(#m)"/>')).toMatchObject({
      'marker-start': 'url(#m)',
      'marker-mid': 'url(#m)',
      'marker-end': 'url(#m)',
    })
    expect(styleOf('<path id="t" marker="url(#m)"/>')).toMatchObject({ 'marker-start': 'none' })
  })

  test('names that browsers keep alive for old files mean the same as the new ones', () => {
    const old = '-webkit-transform:scale(2);-webkit-transform-origin:1px 2px;-webkit-opacity:.5;-webkit-filter:blur(1px)'
    expect(styleOf(`<path id="t" style="${old};-webkit-clip-path:url(#c);-webkit-mask-image:url(#m)"/>`)).toMatchObject({
      transform: 'scale(2)',
      'transform-origin': '1px 2px',
      opacity: '.5',
      filter: 'blur(1px)',
      'clip-path': 'url(#c)',
      mask: 'url(#m)',
    })
    expect(styleOf('<path id="t" style="-webkit-transform:scale(2);transform:none"/>').transform).toBe('none')
    expect(styleOf('<path id="t" style="transform:none;-webkit-transform:scale(2)"/>').transform).toBe('scale(2)')
    expect(styleOf('<path id="t" style="mask:url(#m);mask-image:none;offset:path(\'m0 0h9\')"/>')).toMatchObject({
      mask: 'none',
      'offset-path': "path('m0 0h9')",
    })
  })

  test('sizes and transforms from CSS are kept apart from the attributes, whose grammar differs', () => {
    const body = '<style>rect{width:5px}</style><rect id="t" width="9" transform="scale(2)" style="transform:scale(3)"/>'
    expect(styleOf(body)).toMatchObject({ width: '5px', height: '', transform: 'scale(3)' })
  })

  test.each(['initial', 'unset', 'revert'])('%s in CSS leaves nothing of what the attributes say', (keyword) => {
    const css = ['x', 'width', 'rx', 'transform'].map((name) => `${name}:${keyword}`).join(';')
    expect(styleOf(`<rect id="t" x="1" width="9" rx="2" transform="scale(2)" style="${css}"/>`)).toMatchObject({
      x: '0',
      width: 'auto',
      rx: 'auto',
      transform: 'none',
    })
  })

  test('a size or a transform cannot be inherited from an attribute, and that is reported', () => {
    const body = '<svg style="x:5px" width="9"><rect id="t" x="1" width="1" style="x:inherit;width:inherit"/></svg>'
    expect(inspect(body)).toMatchObject({ style: { x: '5px', width: '' }, invalid: ['width'] })
  })

  test('a size may be automatic, a place may not', () => {
    const { style, invalid } = inspect('<rect id="t" style="x:auto;r:auto;width:auto;rx:auto"/>')
    expect(style).toMatchObject({ x: '', r: '', width: 'auto', rx: 'auto' })
    expect(invalid).toEqual(['x', 'r'])
  })

  test('dashes that are all zero are a solid line', () => {
    expect(inspect('<path id="t" stroke-dasharray="0,0"/>').invalid).toEqual([])
    expect(inspect('<path id="t" stroke-dasharray="5, 3 1px"/>').invalid).toEqual([])
    expect(inspect('<path id="t" stroke-dasharray="5,-3"/>').invalid).toEqual(['stroke-dasharray'])
  })
})

describe('problems of the whole sheet', () => {
  test('are listed for the import warnings', () => {
    const { problems } = inspect(`<style>
      @import url(fonts.css);
      @supports (fill: red) { path { fill: red } }
      path:::bad { fill: red }
      path { stroke: red }
    </style><path id="t"/>`)
    expect(problems).toEqual([
      { code: 'external-reference', detail: '@import' },
      { code: 'unsupported-css', detail: '@supports' },
      { code: 'unsupported-css', detail: 'path:::bad' },
    ])
  })
})
