import { describe, expect, test } from 'vitest'
import type { GrayImage } from '../../../core/types'
import { suggestTrace } from './suggestTrace'

const SIDE = 120

const paint = (tone: (x: number, y: number) => number): GrayImage => ({
  width: SIDE,
  height: SIDE,
  data: Uint8Array.from({ length: SIDE * SIDE }, (_, i) => tone(i % SIDE, Math.floor(i / SIDE))),
})

const invert = ({ data, ...size }: GrayImage): GrayImage => ({ ...size, data: data.map((value) => 255 - value) })

/** Thin lines with soft edges on a sheet that is not quite white. */
const sketch = paint((x, y) => {
  const away = Math.min(Math.abs(x - 60), Math.abs(y - 40), Math.abs(x - y))
  if (away <= 1) return 30
  return away === 2 ? 130 : 232
})
const logo = paint((x, y) => (Math.hypot(x - 60, y - 60) < 38 ? 10 : 255))
const photo = paint((x, y) => Math.round(40 + (x / SIDE) * 150 + Math.sin(y / 9) * 30))
/** A shaded grey thing with a black part, on a white table. Most of the picture is paper white. */
const product = paint((x, y) => {
  if (x > 70 && x < 78 && y > 10 && y < 50) return 12
  return x > 40 && x < 84 && y > 48 && y < 100 ? Math.round(40 + (x - 40) * 3) : 250
})
/** The same thin lines, photographed with the light on one side. */
const unevenSketch = paint((x, y) => (Math.min(Math.abs(x - 60), Math.abs(y - 40)) <= 1 ? 40 : Math.round(236 - (x / SIDE) * 66)))
/** Soft edges everywhere, but no surface of a middle tone. */
const denseSketch = paint((x) => [30, 130, 232, 232, 232, 130][x % 6] ?? 232)

describe('suggestTrace', () => {
  test('reads lines on paper as a sketch', () => {
    expect(suggestTrace(sketch)).toMatchObject({ mode: 'centerline', invert: false })
  })

  test('reads a solid shape as a logo', () => {
    expect(suggestTrace(logo)).toMatchObject({ mode: 'outline', invert: false })
  })

  describe('goes by how thick the ink is', () => {
    const disc = (radius: number): GrayImage => paint((x, y) => (Math.hypot(x - 60, y - 60) < radius ? 10 : 255))
    /** Two upright bars and one across: a bold H. */
    const letter = paint((x, y) => ((x >= 40 && x < 54) || (x >= 70 && x < 84) || (y >= 54 && y < 66 && x >= 40 && x < 84)) && y >= 30 && y < 90 ? 10 : 255)

    test.each([
      ['a disc on 4% of the picture', disc(13)],
      ['a disc on 15%', disc(26)],
      ['a disc on just under 20%', disc(30)],
      ['a bold letter', letter],
    ])('and reads %s as a logo, light or dark', (_name, picture) => {
      expect(suggestTrace(picture)).toMatchObject({ mode: 'outline', invert: false })
      expect(suggestTrace(invert(picture))).toMatchObject({ mode: 'outline', invert: true })
    })

    test('and still reads thin lines as a sketch where they cross, and with one solid dot among them', () => {
      const lines = (x: number, y: number): boolean => Math.min(Math.abs((x % 40) - 20), Math.abs((y % 40) - 20), Math.abs(x - y)) <= 1
      expect(suggestTrace(paint((x, y) => (lines(x, y) ? 20 : 240)))).toMatchObject({ mode: 'centerline' })
      expect(suggestTrace(paint((x, y) => (lines(x, y) || Math.hypot(x - 100, y - 20) < 9 ? 20 : 240)))).toMatchObject({ mode: 'centerline' })
    })

    test('and does not take a short line in a tiny picture for something solid', () => {
      expect(suggestTrace(paint((x, y) => (Math.abs(y - 60) < 4 && x > 20 && x < 100 ? 10 : 245)))).toMatchObject({ mode: 'centerline' })
    })
  })

  test('reads many tones as a photo', () => {
    expect(suggestTrace(photo)).toMatchObject({ mode: 'hatch' })
  })

  test('reads a shaded object on a white ground as a photo', () => {
    expect(suggestTrace(product)).toMatchObject({ mode: 'hatch', invert: false })
  })

  test('is not misled by uneven light on a sketch', () => {
    expect(suggestTrace(unevenSketch)).toMatchObject({ mode: 'centerline', invert: false })
  })

  test('does not take soft edges for the tones of a photo', () => {
    expect(suggestTrace(denseSketch).mode).not.toBe('hatch')
  })

  test('puts the threshold between the ink and the paper', () => {
    const { threshold } = suggestTrace(sketch)

    expect(threshold).toBeGreaterThan(30)
    expect(threshold).toBeLessThan(232)
  })

  test('notices light lines on a dark ground', () => {
    expect(suggestTrace(invert(sketch))).toMatchObject({ mode: 'centerline', invert: true })
  })

  test('never inverts a photo, however dark its edges are', () => {
    const vignette = paint((x, y) => Math.round(240 - Math.hypot(x - 60, y - 60) * 2.6))

    expect(suggestTrace(vignette)).toMatchObject({ mode: 'hatch', invert: false })
  })

  test('copes with an empty page', () => {
    expect(suggestTrace(paint(() => 255))).toMatchObject({ mode: 'centerline', invert: false })
  })
})
