// @vitest-environment jsdom
import { describe, expect, test } from 'vitest'
import type { Drawing } from '../../core/types'
import { importSvg } from './importSvg'
import { draw, outlines, svg, warnings } from './testkit'

/** Ten units square, from the corner it is given. */
const SQUARE = '<path d="M0 0h10v10h-10z"/>'

const drawIn = (attributes: string, markup: string): readonly string[] =>
  outlines(importSvg(svg(attributes, markup), 'test'))

describe('size of the page', () => {
  test('a 100 mm square is exactly 100 mm', () => {
    const { shapes } = draw('<rect width="100" height="100"/>')
    expect(shapes[0].subPaths[0].start).toEqual({ x: 0, y: 0 })
    expect(shapes[0].subPaths[0].segments).toEqual([
      { kind: 'line', to: { x: 100, y: 0 } },
      { kind: 'line', to: { x: 100, y: 100 } },
      { kind: 'line', to: { x: 0, y: 100 } },
    ])
  })

  test.each([
    ['width="100mm" height="100mm" viewBox="0 0 10 10"', 100],
    ['width="10cm" height="10cm" viewBox="0 0 10 10"', 100],
    ['width="4in" height="4in" viewBox="0 0 10 10"', 101.6],
    ['width="72pt" height="72pt" viewBox="0 0 10 10"', 25.4],
    ['width="6pc" height="6pc" viewBox="0 0 10 10"', 25.4],
    ['width="400Q" height="400Q" viewBox="0 0 10 10"', 100],
    ['width="96" height="96px" viewBox="0 0 10 10"', 25.4],
    ['width="6em" height="6rem" viewBox="0 0 10 10"', 25.4],
    ['width="100mm" viewBox="0 0 10 10"', 100],
    ['height="100mm" viewBox="0 0 10 10"', 100],
    ['width="100%" height="100%" viewBox="0 0 10 10"', 10 * (25.4 / 96)],
    ['viewBox="0 0 10 10"', 10 * (25.4 / 96)],
    ['', 10 * (25.4 / 96)],
    ['width="500" height="500"', 10 * (25.4 / 96)],
    ['width="100mm" height="5mm" style="height: 100mm" viewBox="0 0 10 10"', 100],
    ['width="100mm" height="100mm" style="width: 100%; height: auto" viewBox="0 0 10 10"', 100],
    ['width="" height="" viewBox="0 0 10 10"', 10 * (25.4 / 96)],
  ])('with %j ten units are %d mm', (attributes, size) => {
    const { shapes } = importSvg(svg(attributes, SQUARE), 'test')
    expect(shapes[0].subPaths[0].segments[1].to.x).toBeCloseTo(size, 9)
    expect(shapes[0].subPaths[0].segments[1].to.y).toBeCloseTo(size, 9)
  })

  test('a size that makes no sense counts as missing, with a warning', () => {
    const drawing = importSvg(svg('width="0" height="wide" viewBox="0 0 96 96"', SQUARE), 'test')
    expect(drawing.shapes[0].subPaths[0].segments[0].to.x).toBeCloseTo(2.645833, 5)
    expect(warnings(drawing)).toEqual(['bad-value width 1', 'bad-value height 1'])
  })
})

describe('viewBox', () => {
  test('moves the corner of the page', () => {
    expect(drawIn('width="100mm" height="100mm" viewBox="-5 5 10 10"', SQUARE)).toEqual(['50,-50 150,-50 150,50 50,50 Z'])
  })

  test.each([
    ['', '50,0 150,0 150,100 50,100 Z'],
    ['xMinYMin', '0,0 100,0 100,100 0,100 Z'],
    ['xMaxYMid meet', '100,0 200,0 200,100 100,100 Z'],
    ['xMidYMid slice', '0,-50 200,-50 200,150 0,150 Z'],
    ['none', '0,0 200,0 200,100 0,100 Z'],
  ])('fits a square into a wide page with preserveAspectRatio=%j', (aspect, expected) => {
    const attributes = `width="200mm" height="100mm" viewBox="0 0 10 10" ${aspect && `preserveAspectRatio="${aspect}"`}`
    expect(drawIn(attributes, SQUARE)).toEqual([expected])
  })

  test('that makes no sense is passed over with a warning', () => {
    const drawing = importSvg(svg('width="96" height="96" viewBox="0 0 0 10" preserveAspectRatio="big"', SQUARE), 'test')
    expect(drawing.shapes[0].subPaths[0].segments[0].to.x).toBeCloseTo(2.645833, 5)
    expect(warnings(drawing)).toEqual(['bad-value viewBox 1', 'bad-value preserveAspectRatio 1'])
  })
})

describe('groups and transforms', () => {
  test('the innermost transform is applied first', () => {
    expect(outlines(draw(`<g transform="translate(10,20)"><g transform="scale(2)">${SQUARE}</g></g>`))).toEqual([
      '10,20 30,20 30,40 10,40 Z',
    ])
    expect(outlines(draw(`<g transform="scale(2) translate(10,20)">${SQUARE}</g>`))).toEqual(['20,40 40,40 40,60 20,60 Z'])
  })

  test('a transform on the shape itself works too', () => {
    expect(outlines(draw('<rect width="10" height="10" transform="rotate(90 10 10)"/>'))).toEqual([
      '20,0 20,10 10,10 10,0 Z',
    ])
  })

  test('the CSS property beats the attribute and has its own pivot', () => {
    const square = (style: string): string => `<rect width="10" height="10" transform="translate(50)" style="${style}"/>`
    expect(outlines(draw(square('transform: translateX(5px)')))).toEqual(['5,0 15,0 15,10 5,10 Z'])
    expect(outlines(draw(square('transform: rotate(0.25turn); transform-origin: 10px 10px')))).toEqual([
      '20,0 20,10 10,10 10,0 Z',
    ])
    // Percentages are of the page and not of the shape.
    expect(outlines(draw(square('transform: scale(2); transform-origin: 50% 50%')))).toEqual([
      '-50,-50 -30,-50 -30,-30 -50,-30 Z',
    ])
  })

  test('the pivot in CSS beats the attribute, unless it lacks the units that only the attribute may leave out', () => {
    const turned = (attributes: string): Drawing =>
      draw(`<rect width="10" height="10" transform="rotate(90)" ${attributes}/>`)
    expect(outlines(turned('transform-origin="10 10"'))).toEqual(['20,0 20,10 10,10 10,0 Z'])
    expect(outlines(turned('transform-origin="10 10" style="transform-origin: 0 0"'))).toEqual(['0,0 0,10 -10,10 -10,0 Z'])
    const drawing = turned('transform-origin="10 10" style="transform-origin: 5 5"')
    expect(outlines(drawing)).toEqual(['20,0 20,10 10,10 10,0 Z'])
    expect(warnings(drawing)).toEqual(['bad-value transform-origin 1'])
  })

  test('a pivot that makes no sense gives a warning where something turns around it', () => {
    const drawing = draw('<g transform-origin="oops"><rect width="10" height="10" transform="scale(2)" transform-origin="oops"/></g>')
    expect(outlines(drawing)).toEqual(['0,0 20,0 20,20 0,20 Z'])
    expect(warnings(drawing)).toEqual(['bad-value transform-origin 1'])
  })

  test('a transform that is malformed is passed over with a warning', () => {
    const drawing = draw(`<g transform="rotate(10deg)">${SQUARE}</g><g transform="oops"/>`)
    expect(outlines(drawing)).toEqual(['0,0 10,0 10,10 0,10 Z'])
    expect(warnings(drawing)).toEqual(['bad-value transform 1'])
  })

  test('nothing is left of a shape that is squeezed to nothing', () => {
    expect(draw(`<g transform="scale(0)">${SQUARE}</g><g transform="scale(1 0)">${SQUARE}</g>`)).toEqual({
      name: 'test',
      shapes: [],
      warnings: [],
    })
  })

  test('links are groups', () => {
    expect(outlines(draw(`<a href="https://example.com" transform="translate(1)">${SQUARE}</a>`))).toEqual([
      '1,0 11,0 11,10 1,10 Z',
    ])
  })

  test('a transform on the root turns the page around its centre', () => {
    const attributes = 'width="100mm" height="100mm" viewBox="0 0 10 10"'
    expect(drawIn(`${attributes} transform="rotate(90)"`, SQUARE)).toEqual(['100,0 100,100 0,100 0,0 Z'])
    expect(drawIn(`${attributes} style="transform: scale(-1, 1)"`, '<path d="M0 0h2v2h-2z"/>')).toEqual([
      '100,0 80,0 80,20 100,20 Z',
    ])
    expect(drawIn(`${attributes} transform="translate(96)"`, '<path d="M0 0h2v2h-2z"/>')).toEqual([
      '25.4,0 45.4,0 45.4,20 25.4,20 Z',
    ])
  })
})

describe('nested svg', () => {
  test('has its own place, size and view box', () => {
    expect(outlines(draw(`<svg x="10" y="20" width="50" height="50" viewBox="0 0 10 10">${SQUARE}</svg>`))).toEqual([
      '10,20 60,20 60,70 10,70 Z',
    ])
  })

  test('fills its surroundings unless told otherwise', () => {
    expect(outlines(draw(`<svg viewBox="0 0 10 10">${SQUARE}</svg>`))).toEqual(['0,0 100,0 100,100 0,100 Z'])
  })

  test('is what percentages inside it refer to', () => {
    const rect = '<rect width="50%" height="50%"/>'
    expect(outlines(draw(`<svg width="40" height="20">${rect}</svg>`))).toEqual(['0,0 20,0 20,10 0,10 Z'])
    expect(outlines(draw(`<svg width="40" height="20" viewBox="0 0 4 2">${rect}</svg>`))).toEqual(['0,0 20,0 20,10 0,10 Z'])
  })

  test('goes by its attributes alone, because browsers let CSS size and place only the outermost one', () => {
    const style = 'style="x: 50px; y: 50px; width: 100%; height: 1em"'
    const attributes = 'x="10" y="20" width="50" height="50"'
    expect(outlines(draw(`<svg ${attributes} viewBox="0 0 10 10" ${style}>${SQUARE}</svg>`))).toEqual([
      '10,20 60,20 60,70 10,70 Z',
    ])
    expect(outlines(draw(`<svg viewBox="0 0 10 10" ${style}>${SQUARE}</svg>`))).toEqual(['0,0 100,0 100,100 0,100 Z'])
  })

  test('without a width or a height shows nothing', () => {
    expect(draw(`<svg width="0">${SQUARE}</svg>`)).toEqual({ name: 'test', shapes: [], warnings: [] })
  })

  test('unless its contents may stick out, which leaves them at their own size', () => {
    const square = (attributes: string): readonly string[] =>
      outlines(draw(`<svg x="5" width="0" height="50" ${attributes}>${SQUARE}</svg>`))
    expect(square('overflow="visible"')).toEqual(['5,0 15,0 15,10 5,10 Z'])
    expect(square('style="overflow: visible" viewBox="2 2 5 5"')).toEqual(['5,0 15,0 15,10 5,10 Z'])
    expect(square('overflow="scroll"')).toEqual([])
    expect(outlines(draw(`<g overflow="visible"><svg height="0">${SQUARE}</svg></g>`))).toEqual([])
  })
})

describe('use', () => {
  test('draws an element again somewhere else, with its own transform inside', () => {
    const drawing = draw(`<defs><rect id="a" width="5" height="5" transform="translate(1)"/></defs>
      <use href="#a" x="10" y="20" transform="scale(2)"/>
      <use xlink:href="#a"/>`)
    expect(outlines(drawing)).toEqual(['22,40 32,40 32,50 22,50 Z', '1,0 6,0 6,5 1,5 Z'])
    expect(drawing.warnings).toEqual([])
  })

  test('may come before its target, point to another use, and draw a target that is hidden where it stands', () => {
    const drawing = draw(`<use href="#twice"/>
      <g display="none"><g id="twice"><use href="#a"/><use href="#a" x="10"/></g></g>
      <clipPath><path id="a" d="M0 0h1v1z"/></clipPath>`)
    expect(outlines(drawing)).toEqual(['0,0 1,0 1,1 Z', '10,0 11,0 11,1 Z'])
  })

  test('hands its own style to what it draws', () => {
    const drawing = draw(`<g fill="none"><path id="a" d="M0 0h9v9"/><path id="b" fill="white" d="M0 0h9v9"/></g>
      <use href="#a" fill="red" fill-rule="evenodd"/>
      <use href="#b" fill="red"/>`)
    expect(drawing.shapes.map(({ fill }) => fill)).toEqual(['evenodd', null])
    expect(warnings(drawing)).toEqual(['invisible path 1', 'white-area path 1'])
  })

  test('draws a copy without its surroundings, so that style rules no longer see them', () => {
    const drawing = draw(`<style>
        .layer path { fill: none; stroke: red }
        path:first-child { fill-rule: evenodd }
      </style>
      <g class="layer"><path d="M0 0h1v1"/><path id="a" d="M0 0h2v2"/></g>
      <use href="#a"/>`)
    expect(drawing.shapes.map(({ fill }) => fill)).toEqual([null, null, 'evenodd'])
  })

  test('scales a symbol into the size it gives', () => {
    const symbol = `<symbol id="s" viewBox="0 0 10 10">${SQUARE}</symbol>`
    expect(outlines(draw(`${symbol}<use href="#s" x="10" y="10" width="20" height="20"/>`))).toEqual([
      '10,10 30,10 30,30 10,30 Z',
    ])
    expect(outlines(draw(`${symbol}<use href="#s"/>`))).toEqual(['0,0 100,0 100,100 0,100 Z'])
    expect(outlines(draw(`${symbol}<use href="#s" width="0" height="20"/>`))).toEqual([])
  })

  test('overrides the size of a symbol or an svg, but not of a shape', () => {
    expect(
      outlines(draw(`<symbol id="s" width="20" height="20" viewBox="0 0 10 10">${SQUARE}</symbol><use href="#s"/>`)),
    ).toEqual(['0,0 20,0 20,20 0,20 Z'])
    const nested = `<svg id="n" x="1" width="20" height="20" viewBox="0 0 10 10">${SQUARE}</svg>`
    expect(outlines(draw(`${nested}<use href="#n" y="50" width="40" height="40"/>`))).toEqual([
      '1,0 21,0 21,20 1,20 Z',
      '1,50 41,50 41,90 1,90 Z',
    ])
    expect(outlines(draw('<defs><path id="p" d="M0 0h5v5z"/></defs><use href="#p" width="90" height="90"/>'))).toEqual([
      '0,0 5,0 5,5 Z',
    ])
  })

  test('gets its size from its attributes alone, but its place from CSS too', () => {
    const symbol = `<symbol id="s" viewBox="0 0 10 10" style="width: 5px; x: 5px">${SQUARE}</symbol>`
    const style = 'style="x: 10px; width: 90px; height: auto"'
    expect(outlines(draw(`${symbol}<use href="#s" x="1" width="20" height="20" ${style}/>`))).toEqual([
      '10,0 30,0 30,20 10,20 Z',
    ])
    expect(outlines(draw(`${symbol}<use href="#s"/>`))).toEqual(['0,0 100,0 100,100 0,100 Z'])
  })

  test('turns an svg around the middle of its surroundings, as browsers do, but a symbol around 0,0', () => {
    const half = `transform="scale(0.5)">${SQUARE}`
    expect(outlines(draw(`<defs><svg id="n" x="10" ${half}</svg></defs><use href="#n"/>`))).toEqual([
      '30,25 35,25 35,30 30,30 Z',
    ])
    expect(outlines(draw(`<svg id="n" x="10" ${half}</svg>`))).toEqual(['5,0 10,0 10,5 5,5 Z'])
    expect(outlines(draw(`<symbol id="s" x="10" ${half}</symbol><use href="#s"/>`))).toEqual(['5,0 10,0 10,5 5,5 Z'])
  })

  test('that leads nowhere or out of the file gives a warning', () => {
    const drawing = draw(`<use href="#nowhere"/><use/><use href="other.svg#a"/>
      <use href="#hidden-and-wrong" visibility="hidden"/>${SQUARE}`)
    expect(drawing.shapes).toHaveLength(1)
    expect(warnings(drawing)).toEqual(['missing-reference use 2', 'external-reference use 1'])
  })

  test('that contains itself is left out, and the rest is drawn', () => {
    const itself = draw('<g id="a"><path d="M0 0h5v5z"/><use href="#a" x="10"/></g>')
    expect(outlines(itself)).toEqual(['0,0 5,0 5,5 Z'])
    expect(warnings(itself)).toEqual(['missing-reference use 1'])

    const eachOther = draw(`<defs><g id="a"><path d="M0 0h5v5z"/><use href="#b"/></g><g id="b"><use href="#a"/></g></defs>
      <use href="#a"/><use href="#a" x="10"/>`)
    expect(outlines(eachOther)).toEqual(['0,0 5,0 5,5 Z', '10,0 15,0 15,5 Z'])
    expect(warnings(eachOther)).toEqual(['missing-reference use 2'])
  })

  test('of the whole document, or of an element that never shows, draws nothing', () => {
    const page = 'id="page" width="100mm" height="100mm" viewBox="0 0 100 100"'
    expect(drawIn(page, `${SQUARE}<use href="#page"/>`)).toHaveLength(1)
    expect(outlines(draw(`<defs id="d">${SQUARE}</defs><use href="#d"/>`))).toEqual([])
    expect(outlines(draw(`<clipPath id="c">${SQUARE}</clipPath><use href="#c"/>`))).toEqual([])
  })
})

describe('switch', () => {
  test('draws the first child it can', () => {
    const drawing = draw(`<switch>
      <foreignObject requiredExtensions="http://ns.adobe.com/AdobeIllustrator/10.0/" width="1" height="1"><p/></foreignObject>
      <foreignObject width="10" height="10"><p>HTML</p></foreignObject>
      <path d="M0 0h1v1z"/>
      <path d="M0 0h2v2z"/>
    </switch>`)
    expect(outlines(drawing)).toEqual(['0,0 1,0 1,1 Z'])
    expect(drawing.warnings).toEqual([])
  })

  test('goes by language: English, then what names none, then whatever there is', () => {
    const drawing = draw(`<switch><path systemLanguage="fr" d="M0 0h1v1z"/><path systemLanguage="de, en-GB" d="M0 0h2v2z"/></switch>
      <switch><path systemLanguage="fr" d="M0 0h1v1z"/><path d="M0 0h3v3z"/></switch>
      <switch><path systemLanguage="he" d="M0 0h4v4z"/></switch>`)
    expect(outlines(drawing)).toEqual(['0,0 2,0 2,2 Z', '0,0 3,0 3,3 Z', '0,0 4,0 4,4 Z'])
  })

  test('reports what it cannot draw', () => {
    expect(warnings(draw('<switch><foreignObject width="9" height="9">Hi</foreignObject><text>Hi</text></switch>'))).toEqual([
      'unsupported-element foreignObject 1',
    ])
    expect(warnings(draw('<switch/>'))).toEqual([])
  })
})

describe('namespaces', () => {
  const asPath = 'd="M0 0h96v96z"'

  test('a file without a namespace, or with a prefix, is drawn all the same', () => {
    expect(outlines(importSvg(`<svg viewBox="0 0 96 96"><path ${asPath}/></svg>`, 'x'))).toEqual(['0,0 25.4,0 25.4,25.4 Z'])
    const prefixed = `<v:svg xmlns:v="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><v:g><v:path ${asPath}/></v:g></v:svg>`
    expect(outlines(importSvg(prefixed, 'x'))).toEqual(['0,0 25.4,0 25.4,25.4 Z'])
  })

  test('elements of other programs are passed over quietly', () => {
    const drawing = importSvg(
      `<svg xmlns="http://www.w3.org/2000/svg" xmlns:x="urn:x"><x:path ${asPath}/><x:g><path ${asPath}/></x:g></svg>`,
      'x',
    )
    expect(drawing).toEqual({ name: 'x', shapes: [], warnings: [] })
  })
})
