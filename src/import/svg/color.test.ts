import { describe, expect, test } from 'vitest'
import { isClear, isWhite, parseColor } from './color'

const colorOf = (text: string) => {
  const color = parseColor(text)
  if (!color) throw new Error(`${text} is not a colour`)
  return color
}

describe('parseColor', () => {
  test.each([
    '#fff',
    '#FFFFFF',
    '#ffff',
    '#fafafa',
    'White',
    'snow',
    'canvas',
    'window',
    'field',
    'Menu',
    'InfoBackground',
    'rgb(255,255,255)',
    'rgb( 100% , 100% , 100% )',
    'rgb(255 255 255 / 50%)',
    'rgba(250, 251, 252, 1)',
    'hsl(0, 0%, 100%)',
    'hsl(120deg 100% 99%)',
    'hwb(0 100% 0%)',
    'color(display-p3 1.0000 1.0000 1.0000)',
    'color(srgb 100% 100% 99% / 0.5)',
    'lab(100 0 0)',
    'lch(100% 0 none)',
    'oklab(1 0 0)',
    'oklch(0.985 0 0deg / 1)',
    'light-dark(#fff, #000)',
    'light-dark(rgb(255, 255, 255), black)',
  ])('%s is the colour of paper', (text) => {
    expect(isWhite(colorOf(text))).toBe(true)
  })

  test.each([
    '#f9f9f9',
    '#ff0',
    'black',
    'yellow',
    'ivory',
    'rebeccapurple',
    'canvastext',
    'WindowFrame',
    'ThreeDShadow',
    'rgb(255,255,249)',
    'rgb(12.5, 3.2, 0)',
    'hsl(60, 100%, 50%)',
    'hwb(0 60% 60%)',
    'oklch(0.5 0.1 30)',
    'oklch(1 0.1 30)',
    'lab(1 0 0)',
    'lab(100 0 20)',
    'color(display-p3 0.8510 1 1)',
    'color-mix(in srgb, red, blue)',
    'contrast-color(white)',
    'alpha(from red / 0.5)',
    'rgb(from red r g b)',
    'oklch( from #123456 l c h / 80%)',
    'rgb(calc(10 * 2), 0, 0)',
    'hsl(min(1turn, 90deg) 50% 50%)',
    'light-dark(#000, #fff)',
  ])('%s is a colour that shows and is not white', (text) => {
    expect(isWhite(colorOf(text))).toBe(false)
    expect(isClear(colorOf(text))).toBe(false)
  })

  test.each([
    'transparent',
    '#0000',
    '#ff000000',
    'rgba(0,0,0,0)',
    'rgb(255 0 0 / 0)',
    'rgb(255 0 0 / 0%)',
    'hsla(0, 100%, 50%, 0.0)',
    'oklch(0.5 0.1 30 / 0)',
    'color(srgb 0 0 0/0%)',
  ])('%s cannot be seen', (text) => {
    expect(isClear(colorOf(text))).toBe(true)
  })

  test.each(['rgb(0 0 0 / 2%)', '#00000005', 'rgba(255,0,0,-3)'])('%s cannot be seen either, for lack of paint', (text) => {
    expect(isClear(colorOf(text))).toBe(true)
  })

  test('a colour is judged by what it does to white paper', () => {
    expect(isWhite(colorOf('rgb(0 0 0 / 3%)'))).toBe(false)
    expect(isWhite(colorOf('rgb(200 200 200 / 9%)'))).toBe(true)
    expect(isWhite(colorOf('rgb(200 200 200 / 11%)'))).toBe(false)
    expect(isWhite(colorOf('rgb(900 900 900)'))).toBe(true)
  })

  test('reads the screen colour that stands beside an ICC colour', () => {
    expect(isWhite(colorOf('#ffffff icc-color(sRGB, 1, 1, 1)'))).toBe(true)
    expect(isWhite(colorOf('#CD853F icc-color(acmecmyk, 0.11, 0.48, 0.83, 0.00)'))).toBe(false)
  })

  test.each([
    '',
    'bogus',
    'none',
    'currentcolor',
    'constructor',
    'ff0000',
    '#ff',
    '#ff000',
    '#ggg',
    'red;',
    'rgb(255,0)',
    'rgb(1,2,3,4,5)',
    'rgb(a,b,c)',
    'hsl(red, 0%, 0%)',
    'rgb(1,2,3',
    'rgb(from red r g b',
    'calc(1)',
    'from(red)',
    'color(srgb 1 1)',
    'oklch(light 0 0)',
    'light-dark(bogus, red)',
  ])('refuses %j', (text) => {
    expect(parseColor(text)).toBeNull()
  })
})
