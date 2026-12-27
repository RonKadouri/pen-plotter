// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from 'vitest'
import { decodePicture } from './decodePicture'

const FILE = new Blob(['pixels'], { type: 'image/png' })
const close = vi.fn()
const draw = vi.fn()

/** A browser that opens every file as a picture of this size, all in one colour. */
function browserWith({ width, height, color = [255, 255, 255, 255] }: { readonly width: number; readonly height: number; readonly color?: readonly number[] }): void {
  vi.stubGlobal('createImageBitmap', async () => ({ width, height, close }))
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    drawImage: draw,
    getImageData: (_x: number, _y: number, wide: number, high: number) => ({ data: Uint8ClampedArray.from({ length: wide * high * 4 }, (_, i) => color[i % 4] ?? 0) }),
  } as unknown as CanvasRenderingContext2D)
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  close.mockClear()
  draw.mockClear()
})

describe('decodePicture', () => {
  test('gives one grey tone for every pixel, and lets the picture go', async () => {
    browserWith({ width: 30, height: 20, color: [0, 0, 0, 255] })
    const image = await decodePicture(FILE)
    expect(image).toMatchObject({ width: 30, height: 20 })
    expect(image.data).toHaveLength(600)
    expect(new Set(image.data)).toEqual(new Set([0]))
    expect(close).toHaveBeenCalledOnce()
  })

  test('sees nothing as paper, not as ink', async () => {
    browserWith({ width: 4, height: 4, color: [0, 0, 0, 0] })
    expect(new Set((await decodePicture(FILE)).data)).toEqual(new Set([255]))
  })

  test('never asks the browser for more than 4000 pixels a side, and ends at 2000', async () => {
    browserWith({ width: 12_000, height: 600 })
    const image = await decodePicture(FILE)
    expect(draw.mock.calls[0]?.slice(3)).toEqual([4000, 200])
    expect(image).toMatchObject({ width: 2000, height: 100 })
  })

  test.each([
    [12_000, 600, 1 / 6],
    [5000, 3333, 0.4],
    [2000, 2000, 1],
    [30, 20, 1],
  ])('says how much of the size in the file is left: %i by %i', async (width, height, share) => {
    browserWith({ width, height })
    expect((await decodePicture(FILE)).sizeShare).toBeCloseTo(share, 9)
  })

  test('keeps a line of pixels of a picture that is all length', async () => {
    browserWith({ width: 9000, height: 1 })
    expect(await decodePicture(FILE)).toMatchObject({ width: 2000, height: 1 })
  })

  test('lets the picture go when it cannot be read', async () => {
    browserWith({ width: 10, height: 10 })
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    await expect(decodePicture(FILE)).rejects.toThrow(/cannot read pictures/)
    expect(close).toHaveBeenCalledOnce()
  })
})
