// @vitest-environment jsdom
import { describe, expect, test } from 'vitest'
import type { Drawing } from '../../core/types'
import { importSvg } from './importSvg'
import { draw, outlines, svg, warnings } from './testkit'

const TRIANGLE = 'd="M0 0h10v10"'
const NOTHING = { name: 'test', shapes: [], warnings: [] }

describe('hidden content is not drawn and not reported', () => {
  test.each([
    ['display:none', `<path display="none" ${TRIANGLE}/>`],
    ['display:none around it', `<g style="display:none"><g><path ${TRIANGLE}/></g></g>`],
    ['display:none from a class', `<style>.off{display:none}</style><g class="off"><path ${TRIANGLE}/></g>`],
    ['display:none that a child cannot undo', `<g display="none"><path display="inline" ${TRIANGLE}/></g>`],
    ['visibility', `<path visibility="hidden" ${TRIANGLE}/><g visibility="collapse"><path ${TRIANGLE}/></g>`],
    ['opacity', `<path opacity="0" ${TRIANGLE}/><g style="opacity:0%"><g><path ${TRIANGLE}/></g></g>`],
    ['opacity that a child cannot undo', `<g opacity="0"><path opacity="1" ${TRIANGLE}/></g>`],
    ['display:none by an attribute inside a group', `<style>g [data-guide]{display:none}</style><g><path data-guide="1" ${TRIANGLE}/></g>`],
    ['text and pictures too', '<g display="none"><text>Hi</text><image href="a.png" width="9" height="9"/></g>'],
  ])('%s', (_, markup) => {
    expect(draw(markup)).toEqual(NOTHING)
  })

  test.each(['defs', 'symbol', 'clipPath', 'mask', 'pattern', 'marker'])('the inside of %s', (tag) => {
    expect(draw(`<${tag}><path ${TRIANGLE}/><text>Hi</text></${tag}>`)).toEqual(NOTHING)
  })

  test('a child can make itself visible again inside a group with hidden visibility', () => {
    const drawing = draw(`<g visibility="hidden"><path ${TRIANGLE}/><path visibility="visible" d="M0 0h5v5"/></g>`)
    expect(outlines(drawing)).toEqual(['0,0 5,0 5,5 Z'])
  })
})

describe('the outermost svg', () => {
  const page = (attributes: string, content = `<path ${TRIANGLE}/>`): Drawing =>
    importSvg(svg(`width="100mm" height="100mm" viewBox="0 0 100 100" ${attributes}`, content), 'test')

  test.each(['display="none"', 'style="display:none"'])('is shown by browsers whatever its display says: %s', (attributes) => {
    expect(outlines(page(attributes))).toEqual(['0,0 10,0 10,10 Z'])
  })

  test('is shown when a rule for everything hides it, and what is inside goes by the same rule', () => {
    const rule = '<style>:not(.a){display:none}</style>'
    expect(outlines(page('', `${rule}<path class="a" ${TRIANGLE}/><path ${TRIANGLE}/>`))).toHaveLength(1)
  })

  test('can still be made see-through, or hidden with visibility', () => {
    expect(page('opacity="0"')).toEqual(NOTHING)
    expect(page('visibility="hidden"')).toEqual(NOTHING)
  })

  test('says nothing about an svg inside the page', () => {
    expect(draw(`<svg display="none"><path ${TRIANGLE}/></svg>`)).toEqual(NOTHING)
  })
})

describe('fill and stroke', () => {
  test('a shape without any style is filled', () => {
    const drawing = draw(`<path ${TRIANGLE}/>`)
    expect(drawing.shapes[0].fill).toBe('nonzero')
    expect(outlines(drawing)).toEqual(['0,0 10,0 10,10 Z'])
  })

  test('an open line stays open when it has a stroke, whatever its fill', () => {
    const drawing = draw(`<path stroke="red" ${TRIANGLE}/><path stroke="red" fill="none" ${TRIANGLE}/>`)
    expect(outlines(drawing)).toEqual(['0,0 10,0 10,10', '0,0 10,0 10,10'])
    expect(drawing.shapes.map(({ fill }) => fill)).toEqual(['nonzero', null])
  })

  test('the fill rule comes along, inherited or from CSS', () => {
    const drawing = draw(`<style>.r{fill-rule:evenodd}</style>
      <g fill-rule="evenodd"><path ${TRIANGLE}/><path fill-rule="nonzero" ${TRIANGLE}/></g><path class="r" ${TRIANGLE}/>`)
    expect(drawing.shapes.map(({ fill }) => fill)).toEqual(['evenodd', 'nonzero', 'evenodd'])
  })

  test.each([
    ['white', null],
    ['#fff', null],
    ['rgb(250, 251, 252)', null],
    ['rgb(249, 255, 255)', 'nonzero'],
    ['#fafafa80', null],
    ['yellow', 'nonzero'],
    ['currentColor', 'nonzero'],
  ])('a fill of %s is hatched as %s', (fill, expected) => {
    const drawing = draw(`<path fill="${fill}" ${TRIANGLE}/>`)
    expect(drawing.shapes.map((shape) => shape.fill)).toEqual([expected])
  })

  test('currentColor is the color property, inherited', () => {
    const drawing = draw(`<g color="white"><path fill="currentColor" ${TRIANGLE}/></g>`)
    expect(drawing.shapes[0].fill).toBeNull()
  })

  test.each([
    'fill="none"',
    'fill="transparent"',
    'fill="#ff000000"',
    'fill-opacity="0"',
    'fill="none" stroke="none"',
    'fill="none" stroke="black" stroke-width="0"',
    'fill="none" stroke="black" stroke-opacity="0"',
    'fill="none" stroke="rgba(0,0,0,0)"',
    'style="fill:none"',
  ])('%s shows nothing and is counted', (paint) => {
    const drawing = draw(`<path ${paint} ${TRIANGLE}/>`)
    expect(drawing.shapes).toEqual([])
    expect(warnings(drawing)).toEqual(['invisible path 1'])
  })

  test.each([
    ['the lines with which charts catch the mouse', `<path fill="none" stroke="rgba(192,192,192,0.0001)" ${TRIANGLE}/>`],
    ['the squares with which icons do it', '<rect width="100" height="100" fill="#C4C4C4" fill-opacity="0.01"/>'],
    ['the same in white', '<rect x="5" width="24" height="24" fill="#FFFFFF01"/>'],
    ['a group that is barely there', `<g opacity="0.01"><path ${TRIANGLE}/></g>`],
    ['opacities that add up', `<g opacity="0.2"><g opacity="0.2"><path opacity="0.2" ${TRIANGLE}/></g></g>`],
    ['opacities of different kinds', `<path opacity="0.1" fill-opacity="50%" fill="rgb(0 0 0 / 0.3)" ${TRIANGLE}/>`],
  ])('a paint too faint for any eye shows nothing and is counted, such as %s', (_, markup) => {
    const drawing = draw(markup)
    expect(drawing.shapes).toEqual([])
    expect(warnings(drawing)).toEqual([expect.stringMatching(/^invisible (?:path|rect) 1$/)])
  })

  test('opacities count as they reach the paint through a use, and never as more than 1', () => {
    const shared = `<defs><path id="p" fill="black" opacity="0.2" ${TRIANGLE}/></defs>`
    expect(warnings(draw(`${shared}<use href="#p" opacity="0.1"/>`))).toEqual(['invisible path 1'])
    expect(draw(`${shared}<use href="#p" opacity="0.3"/>`).shapes).toHaveLength(1)
    expect(draw(`<g opacity="9"><path fill="rgba(0,0,0,7)" fill-opacity="0.01" ${TRIANGLE}/></g>`).shapes).toEqual([])
  })

  test('a thin veil over the paper leaves it white, and nothing is hatched for it', () => {
    const veil = (attributes: string): string => `<path ${attributes} ${TRIANGLE}/>`
    expect(draw(veil('fill="#d8d8d8" opacity="0.1"')).shapes[0].fill).toBeNull()
    expect(draw(veil('fill="#d8d8d8" opacity="0.3"')).shapes[0].fill).toBe('nonzero')
    expect(warnings(draw('<rect width="100" height="100" fill="#d8d8d8" opacity="0.1"/>'))).toEqual(['background rect 1'])
  })

  test('a line that is only filled shows nothing, because it has no inside', () => {
    const drawing = draw('<line x2="9"/><line x2="9" y2="9"/><polyline points="0,0 9,9"/><path d="M0 0L9 9M5 5z"/>')
    expect(drawing.shapes).toEqual([])
    expect(warnings(drawing)).toEqual(['invisible line 2', 'invisible polyline 1', 'invisible path 1'])
  })

  test('parts of a filled path that have no inside are left out', () => {
    expect(outlines(draw(`<path d="M0 0h10v10zM50 50h20M60 60z"/>`))).toEqual(['0,0 10,0 10,10 Z'])
  })

  test.each([
    ['M0 0H10V10M10 10H0V0', ['0,0 10,0 10,10 0,10 0,0 Z']],
    ['M0 0H10V10m0 0H0V0.001', ['0,0 10,0 10,10 0,10 0,0.001 Z']],
    ['M50 50h9v9zM0 0H10V10M10 10H0V0M60 60h9v9z', ['50,50 59,50 59,59 Z', '0,0 10,0 10,10 0,10 0,0 Z', '60,60 69,60 69,69 Z']],
  ])('an outline in two halves becomes one, because browsers show no line between them: %s', (d, expected) => {
    expect(outlines(draw(`<path d="${d}"/>`))).toEqual(expected)
  })

  test.each([
    ['the second half ends elsewhere', 'M0 0H10V10M10 10H0V5', ['0,0 10,0 10,10 Z', '10,10 0,10 0,5 Z']],
    ['it starts elsewhere', 'M0 0H10V10M10 5H0V0', ['0,0 10,0 10,10 Z', '10,5 0,5 0,0 Z']],
    ['the first is closed', 'M0 0H10V10H0zM0 0H-10V0', ['0,0 10,0 10,10 0,10 Z']],
    ['there are three parts, which browsers fill one by one', 'M0 0H10M10 0V10H0M0 10V0', ['10,0 10,10 0,10 Z']],
    ['there are four single lines, which browsers do not fill', 'M0 0H10M10 0V10M10 10H0M0 10V0', []],
  ])('an outline in parts stays in parts when %s', (_, d, expected) => {
    expect(outlines(draw(`<path d="${d}"/>`))).toEqual(expected)
  })

  test('an outline in two halves stays as it is when it has a stroke', () => {
    expect(outlines(draw('<path stroke="red" d="M0 0H10V10M10 10H0V0"/>'))).toEqual(['0,0 10,0 10,10', '10,10 0,10 0,0'])
  })

  test('a stroked line has nothing to hatch', () => {
    expect(draw('<line x2="9" stroke="black"/>').shapes[0].fill).toBeNull()
  })

  test('an element without any geometry is not worth a warning', () => {
    expect(draw('<path/><path d=""/><path d="M5 5"/><rect width="5"/><polyline points=""/>')).toEqual(NOTHING)
  })
})

describe('dots', () => {
  const NO_LENGTH = ['<path d="M5 5h0"/>', '<path d="M5 5z"/>', '<line x1="5" y1="5" x2="5" y2="5"/>', '<polygon points="5,5"/>']

  test.each(NO_LENGTH)('%s with a stroke is one when its ends are round or square', (markup) => {
    for (const cap of ['round', 'square']) {
      const drawing = draw(`<g stroke="black" stroke-linecap="${cap}">${markup}</g>`)
      expect(drawing.shapes).toEqual([{ subPaths: [{ start: { x: 5, y: 5 }, segments: [], closed: false }], fill: null }])
    }
  })

  test.each(NO_LENGTH)('%s shows nothing when its ends are cut straight, as they are unless told otherwise', (markup) => {
    const drawing = draw(`<g stroke="black">${markup}</g>`)
    expect(drawing.shapes).toEqual([])
    expect(warnings(drawing)).toEqual([expect.stringMatching(/^invisible \w+ 1$/)])
  })

  test('a part without length leaves the rest of its path alone', () => {
    const path = (cap: string): readonly string[] =>
      outlines(draw(`<path fill="none" stroke="black" stroke-linecap="${cap}" d="M10 10H50M30 40zM60 60L60 60M90 90"/>`))
    expect(path('butt')).toEqual(['10,10 50,10'])
    expect(path('round')).toEqual(['10,10 50,10', '30,40', '60,60'])
  })

  test('a line that is all round end and no length is one too, as icon sets draw them', () => {
    const icon = `<g fill="none" stroke="black" stroke-width="2" stroke-linecap="round">
      <line x1="12" y1="8" x2="12.01" y2="8"/><path d="M12 16h.008v.008H12z"/><line x1="12" y1="20" x2="13" y2="20"/></g>`
    expect(outlines(draw(icon))).toEqual(['12,8', '12,16', '12,20 13,20'])
    expect(outlines(draw(icon.replace('round', 'butt')))).toEqual(['12,8 12.01,8', '12,16 12.008,16 12.008,16.008 12,16.008 Z', '12,20 13,20'])
  })

  test('a small shape is not a dot when the width of its stroke is in pixels of the screen', () => {
    const map = svg(
      'width="100mm" height="100mm" viewBox="34 31 1 1"',
      '<path fill="none" stroke="red" stroke-linecap="round" vector-effect="non-scaling-stroke" d="M34.5 31.5h.04"/>',
    )
    expect(outlines(importSvg(map, 'map'))).toEqual(['50,50 54,50'])
  })
})

describe('the page background', () => {
  const PAGE = 'x="0" y="0" width="100" height="100"'

  test.each([
    `<rect ${PAGE} fill="white"/>`,
    '<rect width="100%" height="100%" fill="#fff"/>',
    `<rect ${PAGE} style="fill:#ffffff;stroke:none"/>`,
    `<rect ${PAGE} fill="#fefefe" stroke="white"/>`,
    '<path fill="#fff" d="M0 0h100v100H0z"/>',
    '<path fill="#fff" d="M100 100V0H0v100"/>',
    '<polygon fill="#fff" points="-10,-10 110,-10 110,110 -10,110"/>',
    '<g transform="rotate(45 50 50) translate(-50 -50) scale(2)"><rect width="100" height="100" fill="white"/></g>',
    '<rect x="0.1" y="0.1" width="99.8" height="99.8" fill="white"/>',
    // Programs that trace photographs write straight edges as curves.
    '<path fill="#FEFEFE" d="M0 0C33 0 66 0 100 0C100 33 100 66 100 100C66 100 33 100 0 100C0 66 0 33 0 0Z"/>',
    '<path fill="white" d="M-10-10H110V110H50V105H-10z"/>',
    '<path fill="white" d="M0 0H100V100H0zM200 200h9v9z"/>',
    '<circle cx="50" cy="50" r="72" fill="white"/>',
  ])('%s is left out', (markup) => {
    const drawing = draw(`${markup}<path stroke="red" ${TRIANGLE}/>`)
    expect(drawing.shapes).toHaveLength(1)
    expect(drawing.warnings).toEqual([{ code: 'background', detail: expect.any(String), count: 1 }])
  })

  test.each([
    `<rect ${PAGE} fill="black"/>`,
    `<rect ${PAGE} fill="white" stroke="black"/>`,
    '<rect width="100" height="90" fill="white"/>',
    '<rect x="2" y="2" width="96" height="96" fill="white"/>',
    '<circle cx="50" cy="50" r="50" fill="white"/>',
    '<path fill="white" d="M0 0H100V100L50 50L0 100z"/>',
    '<path fill="white" d="M0 0h100v100h-100zM10 10v80h80v-80z"/>',
    '<path fill="white" d="M0 0C30 20 60 20 100 0V100H0z"/>',
  ])('%s is a drawing', (markup) => {
    const drawing = draw(markup)
    expect(drawing.shapes).toHaveLength(1)
    expect(drawing.warnings).toEqual([])
  })

  test.each([
    '<path fill="white" fill-rule="evenodd" d="M0 0H100V100H0zM-5-5H105V105H-5z"/>',
    '<path fill="white" d="M200 0h100v100h-100z"/>',
  ])('%s is a drawing beside the page', (markup) => {
    const drawing = draw(markup)
    expect(drawing.shapes).toHaveLength(1)
    expect(warnings(drawing)).toEqual(['off-page path 1'])
  })

  test('is measured against the part of the page that can be seen', () => {
    const wide = 'width="200mm" height="100mm" viewBox="0 0 100 100"'
    const white = '<rect width="100" height="100" fill="white"/>'
    expect(warnings(importSvg(svg(wide, white), 'x'))).toEqual(['background rect 1'])
    const cropped = 'width="200mm" height="100mm" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice"'
    const band = '<rect y="25" width="100" height="50" fill="white"/>'
    expect(warnings(importSvg(svg(cropped, band), 'x'))).toEqual(['background rect 1'])
    expect(warnings(importSvg(svg(wide, band), 'x'))).toEqual([])
  })

  test('can be found in a file without a view box', () => {
    const drawing = importSvg(svg('width="200" height="100"', '<rect width="200" height="100" fill="#fff"/>'), 'x')
    expect(warnings(drawing)).toEqual(['background rect 1'])
  })
})

describe('a page that CSS paints', () => {
  const page = (style: string, content = `<path ${TRIANGLE}/>`): Drawing =>
    importSvg(svg(`width="10" height="10" style="${style}"`, content), 'x')

  test.each([
    'background: black',
    'background-color: #F7F9FA',
    'background: white; background-color: navy',
    'background: #1e1e1e no-repeat center',
    'background: white url(paper.png)',
    'background: linear-gradient(white, red)',
    '--page: #333; background: var(--page)',
    'background: black; display: none',
  ])('%s is missing from the drawing, so it is reported', (style) => {
    expect(warnings(page(style))).toEqual(['unsupported-css background 1'])
    expect(warnings(page(style, ''))).toEqual(['unsupported-css background 1'])
  })

  test('so are a picture behind the page and a line around it', () => {
    expect(warnings(page('background-image: linear-gradient(white, red)'))).toEqual(['unsupported-css background-image 1'])
    expect(warnings(page('border: 1px solid black'))).toEqual(['unsupported-css border 1'])
    expect(warnings(page('border: thin dotted #ccc; background: teal'))).toEqual([
      'unsupported-css background 1',
      'unsupported-css border 1',
    ])
  })

  test.each([
    'background: white',
    'background: none',
    'background-color: transparent',
    'background: black; background-color: #fff',
    'background: rgb(0 0 0 / 1%) no-repeat',
    'background: #ffffff; background-color: light-dark(#ffffff, var(--dark, #121212))',
    'enable-background: new 0 0 800 800',
    'background-image: none',
    'border: none',
    'border: 1px',
    'border: 0 solid black',
    'border: 1px solid transparent',
    'border: 2px solid #fff',
  ])('%s looks like paper', (style) => {
    expect(warnings(page(style))).toEqual([])
  })

  test('inside the page there are no backgrounds and no borders', () => {
    const PAINT = 'style="background:red;border:1px solid red"'
    expect(warnings(draw(`<svg ${PAINT}><path ${PAINT} ${TRIANGLE}/></svg>`))).toEqual([])
  })
})

describe('gradients and patterns', () => {
  const gradient = (id: string, ...stops: readonly string[]): string =>
    `<linearGradient id="${id}">${stops.map((stop) => `<stop ${stop}/>`).join('')}</linearGradient>`
  const PAINTS = `<defs>
    ${gradient('dark', 'stop-color="white"', 'offset="1" style="stop-color:#000;stop-opacity:1"')}
    ${gradient('white', 'stop-color="white"', 'offset="1" stop-color="#fff" stop-opacity="0"')}
    ${gradient('clear', 'stop-color="red" stop-opacity="0"', 'offset="1" stop-color="rgba(0,0,0,0)"')}
    ${gradient('empty')}
    <radialGradient id="like-white" xlink:href="#white"/>
    <radialGradient id="like-itself" xlink:href="#like-itself"/>
    <pattern id="pattern" width="9" height="9"><circle r="3"/></pattern>
  </defs>`
  const fillOf = (paint: string): unknown => draw(`${PAINTS}<path fill="${paint}" ${TRIANGLE}/>`)

  test.each([
    ['url(#dark)', 'nonzero'],
    ['url(#white)', null],
    ["url('#like-white')", null],
    ['url(#nowhere) red', 'nonzero'],
    ['url(#nowhere) white', null],
  ])('%s is hatched as %s', (paint, fill) => {
    expect(fillOf(paint)).toMatchObject({ shapes: [{ fill }] })
  })

  test.each([
    ['a gradient that fades in', ['stop-opacity="0.05"', 'offset="1"'], 'nonzero'],
    ['a dark colour beside a faint one that is darker', ['stop-opacity="0.05"', 'offset="1" stop-color="#333"'], 'nonzero'],
    ['a white that fades in', ['stop-color="white" stop-opacity="0.05"', 'offset="1" stop-color="white"'], null],
    ['a white beside something nobody can see', ['stop-color="white"', 'offset="1" stop-opacity="0.01"'], null],
  ])('the strongest part of a gradient decides when it is itself see-through, as in %s', (_, stops, fill) => {
    const markup = `<defs>${gradient('g', ...stops)}</defs><path fill="url(#g)" fill-opacity="0.3" ${TRIANGLE}/>`
    const lost = fill === null ? [] : [{ code: 'gradient', detail: 'path', count: 1 }]
    expect(draw(markup)).toMatchObject({ shapes: [{ fill }], warnings: lost })
  })

  test('a gradient that is hatched evenly is reported, and one that is not is no loss', () => {
    const filled = (paint: string, more = ''): readonly string[] =>
      warnings(draw(`${PAINTS}${gradient('one', 'stop-color="red"')}<path fill="${paint}" ${more} ${TRIANGLE}/>`))
    expect(filled('url(#dark)')).toEqual(['gradient path 1'])
    expect(filled('url(#white)')).toEqual([])
    expect(filled('url(#one)')).toEqual([])
    expect(filled('none', 'stroke="url(#dark)"')).toEqual([])
  })

  test.each([
    ['a variable of the root', '<style>:root{--c:white}</style><linearGradient id="g"><stop stop-color="var(--c)"/></linearGradient>'],
    ['a variable of the gradient', '<linearGradient id="g" style="--c:white"><stop stop-color="var(--c)"/></linearGradient>'],
    ['the current colour', '<g color="white"><linearGradient id="g"><stop stop-color="currentColor"/></linearGradient></g>'],
    ['a colour that is inherited', '<linearGradient id="g" stop-color="white"><stop stop-color="inherit"/></linearGradient>'],
  ])('a stop takes its colour from where the gradient stands: %s', (_, markup) => {
    expect(draw(`${markup}<path fill="url(#g)" ${TRIANGLE}/>`).shapes.map(({ fill }) => fill)).toEqual([null])
  })

  test('shapes that share a gradient come out alike', () => {
    const share = (paint: string): string => `<path fill="url(#${paint})" ${TRIANGLE}/>`.repeat(2)
    const { shapes, warnings: found } = draw(PAINTS + share('dark') + share('white') + share('clear'))
    expect(shapes.map(({ fill }) => fill)).toEqual(['nonzero', 'nonzero', null, null])
    expect(found).toEqual([
      { code: 'gradient', detail: 'path', count: 2 },
      { code: 'invisible', detail: 'path', count: 2 },
    ])
  })

  test.each(['url(#clear)', 'url(#empty)', 'url(#like-itself)'])('%s shows nothing', (paint) => {
    expect(fillOf(paint)).toEqual({ name: 'test', shapes: [], warnings: [{ code: 'invisible', detail: 'path', count: 1 }] })
  })

  test('a perfectly straight line in a gradient is drawn, although browsers leave it out', () => {
    const drawing = draw(`${PAINTS}<path fill="none" stroke="url(#dark)" d="M0 5h10"/>`)
    expect(outlines(drawing)).toEqual(['0,5 10,5'])
  })

  test('a pattern is drawn as a plain fill, with a warning', () => {
    expect(fillOf('url(#pattern)')).toMatchObject({
      shapes: [{ fill: 'nonzero' }],
      warnings: [{ code: 'unsupported-element', detail: 'pattern', count: 1 }],
    })
  })

  test('a paint that cannot be found is reported', () => {
    const drawing = draw(`<path fill="url(#nowhere)" ${TRIANGLE}/><path fill="none" stroke="url(a.svg#b)" ${TRIANGLE}/>
      <path fill="url(#nowhere)" fill-opacity="0" stroke="url(#nowhere)" stroke-width="0" ${TRIANGLE}/>`)
    expect(warnings(drawing)).toEqual(['missing-reference fill 1', 'invisible path 3', 'external-reference stroke 1'])
  })
})
