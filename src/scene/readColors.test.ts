// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { readSceneColors } from './readColors'

afterEach(() => vi.restoreAllMocks())

/** A canvas with one pixel, painted by a browser that knows two ways to write a colour. */
function paintOnePixel(paints: Readonly<Record<string, readonly [number, number, number]>>): void {
  const context = {
    fillStyle: '',
    fillRect: () => undefined,
    getImageData: () => ({ data: [...(paints[context.fillStyle] ?? [0, 0, 0]), 255] }),
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D)
}

test('gives the page’s colours as the browser paints them, however the style sheet writes them', () => {
  paintOnePixel({ 'oklch(1 0 0)': [255, 255, 255], 'oklch(0.7 0.2 47)': [255, 102, 8], '#1a0f0a': [26, 15, 10] })
  const page = document.createElement('div')
  page.style.setProperty('--color-paper', 'oklch(1 0 0)')
  page.style.setProperty('--color-accent', 'oklch(0.7 0.2 47)')
  page.style.setProperty('--color-ink', '#1a0f0a')
  document.body.append(page)

  expect(readSceneColors(page)).toMatchObject({ paper: '#ffffff', carrier: '#ff6608', line: '#1a0f0a' })
})

test('fails, and leaves the flat drawing on the page, when there is no canvas to paint on', () => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  expect(() => readSceneColors(document.body)).toThrow(/canvas/)
})
