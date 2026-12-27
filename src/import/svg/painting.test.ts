// @vitest-environment jsdom
import { describe, expect, test } from 'vitest'
import { createDice, timed } from '../../geometry/testkit'
import { importSvg } from './importSvg'
import { draw, outlines, svg, warnings } from './testkit'

const BLACK = '<rect x="10" y="10" width="60" height="60"/>'
const DISC = '<circle cx="40" cy="40" r="10" fill="white"/>'
const LINE = '<path fill="none" stroke="black" d="M0 80H90"/>'

const coversOf = (markup: string): readonly unknown[] => draw(markup).shapes.map(({ fill, cover = fill }) => cover)

describe('what hides', () => {
  test('is every opaque area, dark or white, by its own fill rule', () => {
    expect(coversOf(`${BLACK}${DISC}<g fill-rule="evenodd">${BLACK}${DISC}</g>`)).toEqual(['nonzero', 'nonzero', 'evenodd', 'evenodd'])
  })

  test.each([
    ['a colour', '<rect x="20" y="20" width="20" height="20" fill="rgb(255 255 255 / 50%)"/>'],
    ['a dark colour', '<rect x="20" y="20" width="20" height="20" fill="#0008"/>'],
    ['a fill', '<rect x="20" y="20" width="20" height="20" fill-opacity=".5"/>'],
    ['a group', '<g opacity=".5"><rect x="20" y="20" width="20" height="20"/></g>'],
    ['a stop of a gradient', `<linearGradient id="g"><stop/><stop offset="1" stop-opacity="0"/></linearGradient>
      <rect x="20" y="20" width="20" height="20" fill="url(#g)"/>`],
  ])('is not %s that is see-through', (_, markup) => {
    expect(coversOf(BLACK + markup)).toEqual(['nonzero', null])
  })

  test('is not a line, nor a white area that a clip, a mask or a blend mode shows only a part of', () => {
    const paints = `<clipPath id="c"><circle cx="30" cy="30" r="5"/></clipPath><mask id="m"><circle cx="30" cy="30" r="5" fill="white"/></mask>`
    expect(coversOf(BLACK + LINE)).toEqual(['nonzero', null])
    for (const part of ['clip-path="url(#c)"', 'mask="url(#m)"', 'style="mix-blend-mode:multiply"']) {
      expect(coversOf(`${paints}${BLACK}<g ${part}>${DISC}</g>`)).toEqual(['nonzero', null])
      // What is dark is drawn whole, so it hides whole.
      expect(coversOf(`${paints}${BLACK}<g ${part}><circle r="9" cx="40" cy="40"/></g>`)).toEqual(['nonzero', 'nonzero'])
    }
  })

  test('is a white area in a clip or a mask around the whole page, as drawing programs write them', () => {
    const whole = `<clipPath id="c"><path d="M0 0h100v100H0z"/></clipPath><mask id="m"><path fill="#fff" d="M0 0h100v100H0z"/></mask>`
    expect(coversOf(`${whole}<g clip-path="url(#c)" mask="url(#m)">${BLACK}${DISC}</g>`)).toEqual(['nonzero', 'nonzero'])
  })

  test('goes by the paint of the shape that a mask uses', () => {
    const mask = (fill: string): string => `<defs><rect id="r" width="100" height="100"/></defs><mask id="m"><use href="#r" fill="${fill}"/></mask>`
    expect(coversOf(`${mask('white')}${BLACK}<g mask="url(#m)">${DISC}</g>`)).toEqual(['nonzero', 'nonzero'])
    expect(coversOf(`${mask('gray')}${BLACK}<g mask="url(#m)">${DISC}</g>`)).toEqual(['nonzero', null])
  })

  test.each([
    ['whole page', '<rect id="r" width="100" height="100"/>', '', 'nonzero'],
    ['whole page once it is moved there', '<rect id="r" x="-90" y="5" width="100" height="100"/>', 'x="90" y="-5"', 'nonzero'],
    ['whole page once it is made larger', '<rect id="r" width="10" height="10"/>', 'transform="scale(10)"', 'nonzero'],
    ['page moved away', '<rect id="r" width="100" height="100"/>', 'x="50"', null],
    ['part of the page', '<circle id="r" cx="30" cy="30" r="5"/>', '', null],
    ['whole group, which no browser clips to', '<g id="r"><rect width="100" height="100"/></g>', '', null],
    ['page through two uses, which none does either', '<rect id="q" width="100" height="100"/><use id="r" href="#q"/>', '', null],
    ['shape that is missing', '', '', null],
  ])('goes by the shape a clip refers to, as Illustrator writes them: the %s', (_, defs, use, cover) => {
    const clip = `<defs>${defs}</defs><clipPath id="c"><use href="#r" ${use} style="overflow:visible"/></clipPath>`
    expect(coversOf(`${clip}${BLACK}<g clip-path="url(#c)">${DISC}</g>`)).toEqual(['nonzero', cover])
  })

  test.each([
    ['hidden shape', '<rect id="r" width="100" height="100" display="none"/>', '', ''],
    ['invisible shape', '<rect id="r" width="100" height="100" visibility="hidden"/>', '', ''],
    ['hidden use', '<rect id="r" width="100" height="100"/>', 'display="none"', ''],
    ['invisible use', '<rect id="r" width="100" height="100"/>', 'visibility="hidden"', ''],
    ['shape that is clipped', '<rect id="r" width="100" height="100" clip-path="url(#small)"/>', '', ''],
    ['use that is clipped', '<rect id="r" width="100" height="100"/>', 'clip-path="url(#small)"', ''],
    ['clip that is clipped', '<rect id="r" width="100" height="100"/>', '', 'clip-path="url(#small)"'],
  ])('is not a white area behind a clip or a mask that shows less than its shape: a %s', (_, shape, use, target) => {
    const small = '<clipPath id="small"><rect width="5" height="5"/></clipPath>'
    const effects = `<clipPath id="c" ${target}><use href="#r" ${use}/></clipPath><mask id="m" ${target}><use href="#r" fill="white" ${use}/></mask>`
    for (const part of ['clip-path="url(#c)"', 'mask="url(#m)"']) {
      expect(coversOf(`<defs>${small}${shape}</defs>${effects}${BLACK}<g ${part}>${DISC}</g>`)).toEqual(['nonzero', null])
    }
  })

  test.each(['display="none"', 'visibility="hidden"', 'clip-path="url(#small)"'])('is not one behind a clip whose own shape has %s', (effect) => {
    const clips = `<clipPath id="small"><rect width="5" height="5"/></clipPath><clipPath id="c"><rect width="100" height="100" ${effect}/></clipPath>`
    expect(coversOf(`${clips}${BLACK}<g clip-path="url(#c)">${DISC}</g>`)).toEqual(['nonzero', null])
  })

  test.each([
    ['see-through use', '', 'opacity=".5"'],
    ['see-through shape', 'opacity=".5"', ''],
    ['dark line around its shape', 'stroke="black" stroke-width="20"', ''],
  ])('is not one behind a mask with a %s', (_, shape, use) => {
    const mask = `<defs><rect id="r" width="100" height="100" fill="white" ${shape}/></defs><mask id="m"><use href="#r" ${use}/></mask>`
    expect(coversOf(`${mask}${BLACK}<g mask="url(#m)">${DISC}</g>`)).toEqual(['nonzero', null])
  })

  test('is one behind a clip that is not displayed itself, as no clip is, or whose shape shows again', () => {
    const clip = '<clipPath id="c" display="none" visibility="hidden"><rect width="100" height="100" visibility="visible"/></clipPath>'
    expect(coversOf(`${clip}${BLACK}<g clip-path="url(#c)">${DISC}</g>`)).toEqual(['nonzero', 'nonzero'])
  })
})

describe('white on white', () => {
  test('is left out and reported, with or without a white line around it', () => {
    const drawing = draw(`${DISC}<g stroke="white">${DISC}</g>${LINE}`)
    expect(outlines(drawing)).toEqual(['0,80 90,80'])
    expect(warnings(drawing)).toEqual(['white-area circle 2'])
  })

  test('keeps its outline on top of anything dark, whole or in part', () => {
    const under = ['<rect x="45" y="0" width="50" height="90"/>', '<path stroke="black" d="M0 40H90"/>', '<path fill="#0002" d="M0 0H90V90z"/>']
    for (const markup of under) expect(draw(markup + DISC)).toMatchObject({ shapes: [{}, { cover: 'nonzero' }], warnings: [] })
  })

  test('keeps its outline on a wide line that it only touches the side of', () => {
    const wide = (width: number): number => draw(`<path stroke="black" stroke-width="${width}" d="M0 55H90"/>${DISC}`).shapes.length
    expect(wide(20)).toBe(2)
    expect(wide(5)).toBe(1)
    const beside = '<rect x="40" y="59" width="9" height="1" fill="none" stroke="black" stroke-width="8"/><rect x="20" y="61" width="60" height="30" fill="white"/>'
    expect(draw(beside).shapes).toHaveLength(2)
  })

  test('is left out where the dark area below is hidden by another white one, ends beside it, or comes later', () => {
    const card = '<rect x="20" y="20" width="40" height="40" fill="white"/>'
    expect(warnings(draw(BLACK + card + DISC))).toEqual(['white-area circle 1'])
    expect(warnings(draw(`<path d="M0 0H30V90H0zM50 0H90V90H50z"/>${DISC}`))).toEqual(['white-area circle 1'])
    expect(warnings(draw(DISC + BLACK))).toEqual(['white-area circle 1'])
  })

  test('keeps its outline where only a small corner of it is dark below', () => {
    const [corner, large] = ['<path d="M-20-20L4 1L1 4z"/>', '<path fill="white" d="M0 0H90V90H0z"/>']
    expect(draw(corner + large).shapes).toHaveLength(2)
    expect(draw(`<path d="M92 50L88 52L95 60z"/>${large}`).shapes).toHaveLength(2)
  })

  test('keeps its outline where it reaches only a little over what is dark, from any side', () => {
    const card = '<path d="M0 0H100V100H0z"/><path fill="white" d="M5 5H95V95H5z"/>'
    const bands = ['M40 2.5H60V60H40z', 'M40 40H60V97.5H40z', 'M2.5 40H60V60H2.5z', 'M40 40H97.5V60H40z', 'M40 2.5H60V97.5H40z']
    for (const band of bands) expect(draw(`${card}<path fill="white" d="${band}"/>`).shapes, band).toHaveLength(3)
    // A corner alone, and a round end.
    expect(draw(`${card}<path fill="white" d="M3 3H60V60H3z"/>`).shapes).toHaveLength(3)
    expect(draw(`${card}<circle cx="50" cy="33" r="30" fill="white"/>`).shapes).toHaveLength(3)
    expect(draw(`${card}<path fill="white" d="M5 40H60V60H5z"/>`).shapes).toHaveLength(2)
  })

  test('is found quickly among thousands of others', () => {
    const dice = createDice(5)
    const discs = (count: number, fill: string): string =>
      Array.from({ length: count }, () => `<circle cx="${dice.number(0, 100)}" cy="${dice.number(0, 100)}" r="${dice.number(2, 7)}" fill="${fill}"/>`).join('')
    const { ms } = timed(() => draw(discs(1500, 'black') + discs(1500, 'white')))
    expect(ms).toBeLessThan(900)
  })

  test('is found on thin bars, and on one small mark', () => {
    const bars = Array.from({ length: 9 }, (_, i) => `M0 ${10 * i + 4}h90v.3h-90z`).join('')
    expect(draw(`<path d="${bars}"/>${DISC}`).shapes).toHaveLength(2)
    expect(draw(`<path d="M40 40h.5v.5h-.5z"/>${DISC}`).shapes).toHaveLength(2)
  })

  test('is all there is in a drawing for a dark page, which is drawn in outline', () => {
    const drawing = draw(`${DISC}<rect width="5" height="5" fill="#fff"/>`)
    expect(drawing.shapes).toHaveLength(2)
    expect(drawing.warnings).toEqual([])
  })

  test('keeps its outline where something that is not drawn here may be dark below it', () => {
    const photo = '<image href="a.png" width="90" height="90"/>'
    expect(draw(photo + DISC + LINE).shapes).toHaveLength(2)
    expect(draw(DISC + photo + LINE).shapes).toHaveLength(1)
    const page = importSvg(svg('width="100" height="100" style="background:navy"', DISC + LINE), 'x')
    expect(page.shapes).toHaveLength(2)
  })
})

describe('a white page', () => {
  const PAGE = '<rect width="100" height="100" fill="white"/>'

  test('on top of something dark hides it without getting an outline of its own', () => {
    const drawing = draw(BLACK + PAGE + LINE)
    expect(outlines(drawing)).toHaveLength(2)
    expect(drawing.shapes[1]).toMatchObject({ subPaths: [], fill: null, cover: 'nonzero', area: [{ closed: true }] })
    expect(warnings(drawing)).toEqual(['background rect 1'])
  })

  test('below everything is nothing at all', () => {
    expect(draw(PAGE + LINE).shapes).toHaveLength(1)
    expect(draw(PAGE)).toMatchObject({ shapes: [], warnings: [{ code: 'background' }] })
  })
})

describe('a white line', () => {
  const line = (d: string): string => `<path fill="none" stroke="white" d="${d}"/>`

  test('through a dark area cannot be shown, so it is reported', () => {
    expect(warnings(draw(BLACK + line('M0 40H90')))).toEqual(['white-line path 1'])
    expect(warnings(draw(BLACK + line('M30 30C30 40 50 40 50 30')))).toEqual(['white-line path 1'])
  })

  test('is looked for quickly, on a dark area with thousands of corners and one long side', () => {
    const around = Array.from({ length: 20_000 }, (_, i) => {
      const [turn, reach] = [(i / 20_000) * 1.5 * Math.PI, 40 + 3 * Math.sin(i / 50)]
      return `L${50 + reach * Math.cos(turn)} ${50 + reach * Math.sin(turn)}`
    }).join('')
    const dice = createDice(6)
    const lines = Array.from({ length: 1500 }, () => {
      const [x, y] = [dice.number(55, 80), dice.number(5, 40)]
      return line(`M${x} ${y}${Array.from({ length: 30 }, () => `l${dice.number(-0.5, 0.5)} ${dice.number(-0.5, 0.5)}`).join('')}`)
    })
    const { result, ms } = timed(() => draw(`<path d="M50 50${around}z"/>${lines.join('')}`))
    expect(result.shapes).toHaveLength(1501)
    expect(ms).toBeLessThan(1000)
  })

  test('beside it, along its edge, below it or around a white area is no loss', () => {
    expect(warnings(draw(BLACK + line('M0 80H90') + line('M10 10H70V70')))).toEqual([])
    expect(warnings(draw(line('M0 40H90') + BLACK))).toEqual([])
    expect(warnings(draw(`${BLACK}<g stroke="white">${DISC}</g>`))).toEqual([])
    expect(warnings(draw(`<rect x="10" y="10" width="60" height="60" stroke="white"/>`))).toEqual([])
  })
})
