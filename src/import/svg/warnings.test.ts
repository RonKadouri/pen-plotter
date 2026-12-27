// @vitest-environment jsdom
import { describe, expect, test } from 'vitest'
import { importSvg } from './importSvg'
import { draw, outlines, svg, warnings } from './testkit'
import { createWarningTally } from './warnings'

const SHAPE = 'd="M0 0h10v10z"'

describe('createWarningTally', () => {
  test('keeps one entry for each code and detail, in order of appearance', () => {
    const { warn, list } = createWarningTally()
    warn('invisible', 'line')
    warn('bad-value', 'width')
    warn('invisible', 'line')
    warn('invisible', 'path')
    expect(list()).toEqual([
      { code: 'invisible', detail: 'line', count: 2 },
      { code: 'bad-value', detail: 'width', count: 1 },
      { code: 'invisible', detail: 'path', count: 1 },
    ])
  })
})

describe('elements that cannot be drawn', () => {
  test('text counts once however many parts it has, and only when there is something to read', () => {
    const drawing = draw(`<text>Hello <tspan>there</tspan></text><text><tspan fill="red">Hi</tspan></text>
      <text> </text><text/><text visibility="hidden">Hi</text><text fill="none">Hi</text>`)
    expect(warnings(drawing)).toEqual(['unsupported-element text 2'])
  })

  const HTML = 'xmlns="http://www.w3.org/1999/xhtml"'

  test.each([
    ['a visible part of a hidden text', '<text visibility="hidden">A<tspan visibility="visible">B</tspan></text>'],
    ['a visible part of a part', '<text visibility="hidden"><tspan><tspan style="visibility:visible">B</tspan></tspan></text>'],
    ['a painted part of a text without paint', '<text fill="none">A<tspan stroke="red">B</tspan></text>'],
    ['a link in a text', '<text><a href="#x">B</a></text>'],
    ['text in a CDATA section', '<text><![CDATA[B]]></text>'],
  ])('%s is missed', (_, markup) => {
    expect(warnings(draw(markup))).toEqual(['unsupported-element text 1'])
  })

  test.each([
    ['a part without paint', '<text fill="none">A<tspan>B</tspan></text>'],
    ['a part that is not displayed', '<text><tspan display="none">B</tspan></text>'],
    ['a see-through part', '<text><tspan opacity="0">B</tspan></text>'],
    ['the title of a text', '<text><title>B</title><!-- C --></text>'],
    ['HTML that is not displayed', `<foreignObject width="9" height="9"><p ${HTML} style="display:none">Hi</p></foreignObject>`],
    ['HTML that hides itself', `<foreignObject width="9" height="9"><p ${HTML} style="visibility:hidden">Hi</p></foreignObject>`],
    ['a style sheet for HTML', `<foreignObject width="9" height="9"><style ${HTML}>p{}</style></foreignObject>`],
  ])('%s is not missed', (_, markup) => {
    expect(warnings(draw(markup))).toEqual([])
  })

  test('HTML can show itself in a hidden foreignObject', () => {
    const drawing = draw(`<foreignObject visibility="hidden" width="9" height="9">
      <div ${HTML}><p style="visibility:visible">Hi</p></div></foreignObject>
      <foreignObject visibility="hidden" width="9" height="9"><p ${HTML}>Hi</p></foreignObject>`)
    expect(warnings(drawing)).toEqual(['unsupported-element foreignObject 1'])
  })

  test('pictures count when they have a source and a size', () => {
    const drawing = draw(`<image href="a.png" width="9" height="9"/><image xlink:href="data:image/png;base64,AAAA"/>
      <image width="9" height="9"/><image href="a.png" width="0" height="9"/>
      <image href="a.png" width="9" height="9" visibility="hidden"/>`)
    expect(warnings(drawing)).toEqual(['unsupported-element image 2'])
  })

  test('foreignObject counts when it holds something', () => {
    const drawing = draw(`<foreignObject width="9" height="9"><p xmlns="http://www.w3.org/1999/xhtml">Hi</p></foreignObject>
      <foreignObject width="9" height="9"/><foreignObject width="0" height="9">Hi</foreignObject>`)
    expect(warnings(drawing)).toEqual(['unsupported-element foreignObject 1'])
  })

  test('elements nobody knows are reported by name when they hold something', () => {
    const drawing = draw(`<layer><path ${SHAPE}/></layer><textArea width="50">Hi</textArea><layer visibility="hidden">A</layer>`)
    expect(warnings(drawing)).toEqual(['unsupported-element layer 1', 'unsupported-element textArea 1'])
  })

  test('notes that a program writes for itself are not missed, even without a namespace of their own', () => {
    expect(warnings(draw(`<path ${SHAPE}/><zoom style="dark" value="|:#F7F9FA"/><grid> </grid>`))).toEqual([])
  })

  test('the text Inkscape once wrote as flowRoot counts only when it is not empty', () => {
    const region = '<flowRegion><rect width="9" height="9"/></flowRegion>'
    const drawing = draw(`<flowRoot>${region}<flowPara>Hi</flowPara></flowRoot><flowRoot>${region}<flowPara/></flowRoot>`)
    expect(warnings(drawing)).toEqual(['unsupported-element flowRoot 1'])
  })

  test('elements that never show are ignored quietly', () => {
    const drawing = draw(`<title>T</title><desc>D</desc><metadata><x>1</x></metadata><script>1</script><defs/>
      <view/><filter id="f"><feOffset/></filter><cursor/><color-profile/><font><glyph/></font><path ${SHAPE}/>`)
    expect(drawing.shapes).toHaveLength(1)
    expect(drawing.warnings).toEqual([])
  })

  test('an animation is reported wherever it is, because it can show what is hidden at first', () => {
    const drawing = draw(`<path ${SHAPE}><animate attributeName="d"/><title>T</title></path>
      <g opacity="0"><set attributeName="opacity" to="1"/><path ${SHAPE}/></g>
      <animateTransform xlink:href="#a"/>`)
    expect(drawing.shapes).toHaveLength(1)
    expect(warnings(drawing)).toEqual([
      'unsupported-element animateTransform 1',
      'unsupported-element animate 1',
      'unsupported-element set 1',
    ])
  })
})

describe('effects that are left out', () => {
  const DEFS = '<defs><clipPath id="c"/><mask id="m"/><filter id="f"/><marker id="a"/></defs>'

  test('clip, mask and filter are counted once for each element that is drawn without them', () => {
    const drawing = draw(`${DEFS}<g clip-path="url(#c)"><path ${SHAPE} mask="url(#m)"/><path ${SHAPE}/></g>
      <path ${SHAPE} style="clip-path:url(#c);filter:blur(2px)"/>`)
    expect(outlines(drawing)).toHaveLength(3)
    expect(warnings(drawing)).toEqual([
      'unsupported-attribute mask 1',
      'unsupported-attribute clip-path 2',
      'unsupported-attribute filter 1',
    ])
  })

  test('do not count where nothing is drawn', () => {
    const drawing = draw(`${DEFS}<g clip-path="url(#c)"/><g mask="url(#m)" display="none"><path ${SHAPE}/></g>
      <path ${SHAPE} clip-path="none" mask="none" filter="none" marker-end="none"/>`)
    expect(warnings(drawing)).toEqual([])
  })

  test('count even when they lead nowhere, because the file asks for them', () => {
    const drawing = draw(`<path ${SHAPE} clip-path="url(#nowhere)" marker-end="url(#nowhere)"/>`)
    expect(warnings(drawing)).toEqual(['unsupported-attribute marker-end 1', 'unsupported-attribute clip-path 1'])
  })

  test('markers count on lines only, inherited or not, even when the line itself cannot be seen', () => {
    const drawing = draw(`${DEFS}<g marker-end="url(#a)"><path stroke="red" d="M0 0h9"/><rect width="9" height="9"/></g>
      <line x2="9" stroke="red" style="marker:url(#a)"/><polyline points="0,0 9,9" marker-start="url(#a)"/>`)
    expect(warnings(drawing)).toEqual([
      'unsupported-attribute marker-end 2',
      'unsupported-attribute marker-start 2',
      'unsupported-attribute marker-mid 1',
      'invisible polyline 1',
    ])
  })

  test('markers need a point to sit on, and one is enough', () => {
    const MARKER = 'marker-start="url(#a)"'
    const shown = `<path d="M5 5" ${MARKER}/><path d=" m5 5 5" ${MARKER}/><polyline points="5-5" ${MARKER}/>`
    const notShown = `<path ${MARKER}/><path d="" ${MARKER}/><polyline points="5" ${MARKER}/><polygon ${MARKER}/>`
    expect(warnings(draw(DEFS + shown))).toEqual(['unsupported-attribute marker-start 3', 'bad-path path 1'])
    expect(warnings(draw(DEFS + notShown))).toEqual(['bad-value points 1'])
  })

  test('dashes count when there is a stroke to break up', () => {
    const drawing = draw(`<g stroke-dasharray="5 3"><path stroke="red" ${SHAPE}/><path ${SHAPE}/></g>
      <path stroke="red" stroke-dasharray="none" ${SHAPE}/><path stroke="red" stroke-dasharray="0" ${SHAPE}/>`)
    expect(warnings(drawing)).toEqual(['unsupported-attribute stroke-dasharray 1'])
  })

  test('other ways to move an element are reported', () => {
    const drawing = draw(`<path ${SHAPE} style="translate:5px;rotate:45deg;scale:2"/><path ${SHAPE} style="translate:5px"/>
      <path ${SHAPE} style="transform:rotate(9deg);transform-box:fill-box"/><path ${SHAPE} style="transform-box:fill-box"/>
      <path d="M0 0h1v1z" style="d:path('M0 0h9v9z')"/>`)
    expect(warnings(drawing)).toEqual([
      'unsupported-css translate 2',
      'unsupported-css rotate 1',
      'unsupported-css scale 1',
      'unsupported-attribute transform-box 1',
      'unsupported-css d 1',
    ])
  })
})

describe('lines that CSS puts around an element', () => {
  test('are reported when they can be seen', () => {
    const drawing = draw(`<style>.on{outline:1px dashed red}</style><g class="on"><path class="on" ${SHAPE}/></g>
      <path ${SHAPE} style="outline:none"/><path ${SHAPE} style="outline:0"/><path ${SHAPE} style="outline:thin solid white"/>`)
    expect(warnings(drawing)).toEqual(['unsupported-css outline 2'])
  })
})

describe('mistakes in the file', () => {
  test('a value that makes no sense is reported by the name of its attribute', () => {
    const drawing = draw(`<path ${SHAPE} fill="bogus" stroke="#12"/><rect width="wide" height="9"/>
      <g transform="rotate(" stroke-width="thick"><circle r="5" cx="1.2.3"/></g>`)
    expect(outlines(drawing)).toHaveLength(2)
    expect(warnings(drawing)).toEqual([
      'bad-value fill 1',
      'bad-value stroke 1',
      'bad-value width 1',
      'bad-value cx 1',
      'bad-value stroke-width 1',
      'bad-value transform 1',
      'off-page circle 1',
    ])
  })

  test('nothing is said about mistakes on what could not be seen anyway', () => {
    expect(warnings(draw(`<path d="oops" fill="none"/><rect width="wide" fill="none"/>
      <g fill="bogus" transform="oops"/><g display="none" fill="bogus"><path d="oops"/></g>`))).toEqual([])
  })

  test('a broken path is drawn up to the mistake', () => {
    const drawing = draw('<path d="M0 0h10v10z M20 20 oops"/><path d="oops"/>')
    expect(outlines(drawing)).toEqual(['0,0 10,0 10,10 Z'])
    expect(warnings(drawing)).toEqual(['bad-path path 2'])
  })

  test('coordinates that are out of all proportion are left out', () => {
    const drawing = draw('<path transform="scale(1e200)" d="M0 0h1e200v1z" stroke="red"/>')
    expect(drawing.shapes).toEqual([])
    expect(warnings(drawing)).toEqual(['bad-value path 1'])
  })
})

describe('style sheets', () => {
  test('what cannot be followed is reported', () => {
    const drawing = draw(`<style>
      @import url("https://example.com/a.css");
      @media (min-width: 600px) { path { fill: red } }
      @media print { path { display: none } }
      path:hover:nonsense(1) { fill: none }
      </style><path ${SHAPE}/>`)
    expect(drawing.shapes).toHaveLength(1)
    expect(warnings(drawing)).toEqual([
      'external-reference @import 1',
      'unsupported-css @media 1',
      'unsupported-css path:hover:nonsense(1) 1',
    ])
  })

  test('a style sheet in another file is reported', () => {
    const text = `<?xml-stylesheet type="text/css" href="a.css"?>${svg('', `<path ${SHAPE}/>`)}`
    expect(warnings(importSvg(text, 'x'))).toEqual(['external-reference xml-stylesheet 1'])
    const link = '<link xmlns="http://www.w3.org/1999/xhtml" rel="stylesheet" href="a.css"/>'
    expect(warnings(draw(`${link}${link.replace('stylesheet', 'icon')}<path ${SHAPE}/>`))).toEqual([
      'external-reference link 1',
    ])
  })
})
