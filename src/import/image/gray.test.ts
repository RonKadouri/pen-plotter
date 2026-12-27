import { describe, expect, test } from 'vitest'
import type { GrayImage } from '../../core/types'
import { checkImage, doubleSize, imageBounds, limitSize, MAX_IMAGE_SIDE, MM_PER_PIXEL, toGray } from './gray'
import { at, blankPage, drawLines } from './test-pictures'

const rgba = (...pixels: readonly (readonly [number, number, number, number])[]): Uint8ClampedArray =>
  new Uint8ClampedArray(pixels.flat())

const gray = (width: number, height: number, values: readonly number[]): GrayImage => ({
  width,
  height,
  data: Uint8Array.from(values),
})

const flat = (width: number, height: number, value: number): GrayImage => ({
  width,
  height,
  data: new Uint8Array(width * height).fill(value),
})

const mean = ({ data }: GrayImage): number => data.reduce((sum, value) => sum + value, 0) / data.length

describe('toGray', () => {
  test('keeps black, white and neutral grey as they are', () => {
    const image = toGray(rgba([0, 0, 0, 255], [255, 255, 255, 255], [90, 90, 90, 255]), 3, 1)
    expect(image).toEqual(gray(3, 1, [0, 255, 90]))
  })

  test('weighs colours by Rec. 709 luma', () => {
    const { data } = toGray(rgba([255, 0, 0, 255], [0, 255, 0, 255], [0, 0, 255, 255]), 3, 1)
    expect([...data]).toEqual([54, 182, 18])
  })

  test('lays transparent pixels on white paper', () => {
    const { data } = toGray(rgba([0, 0, 0, 0], [0, 0, 0, 51], [100, 100, 100, 128]), 3, 1)
    expect([...data]).toEqual([255, 204, 177])
  })

  test('refuses pixel data that does not match the size', () => {
    expect(() => toGray(rgba([0, 0, 0, 255]), 2, 1)).toThrow(RangeError)
  })
})

describe('checkImage', () => {
  test.each([
    ['no width', { width: 0, height: 1, data: new Uint8Array(0) }],
    ['a fractional height', { width: 2, height: 1.5, data: new Uint8Array(3) }],
    ['a size that is not a number', { width: Number.NaN, height: 1, data: new Uint8Array(0) }],
    ['too few pixels', { width: 2, height: 2, data: new Uint8Array(3) }],
  ])('refuses %s', (_name, image) => {
    expect(() => checkImage(image)).toThrow(RangeError)
  })
})

describe('limitSize', () => {
  test('returns a picture that is small enough untouched', () => {
    const image = flat(MAX_IMAGE_SIDE, 3, 10)
    expect(limitSize(image)).toBe(image)
  })

  test('never enlarges', () => {
    const image = flat(10, 5, 10)
    expect(limitSize(image, 100)).toBe(image)
  })

  test('shrinks the longer side to the limit and keeps the proportions', () => {
    expect(limitSize(flat(4000, 1000, 7))).toMatchObject({ width: 2000, height: 500 })
    expect(limitSize(flat(300, 3000, 7))).toMatchObject({ width: 200, height: 2000 })
  })

  test('averages the area each new pixel covers, also when it covers parts of pixels', () => {
    expect(limitSize(gray(4, 2, [0, 100, 255, 255, 100, 200, 255, 255]), 2)).toEqual(gray(2, 1, [100, 255]))
    expect(limitSize(gray(3, 1, [0, 90, 255]), 2)).toEqual(gray(2, 1, [30, 200]))
  })

  test('keeps the overall brightness of a detailed picture', () => {
    const image = gray(97, 61, Array.from({ length: 97 * 61 }, (_, i) => (i * 7919) % 256))
    expect(mean(limitSize(image, 40))).toBeCloseTo(mean(image), 0)
  })

  test('keeps at least one pixel of a very thin picture', () => {
    expect(limitSize(flat(5000, 1, 42), 100)).toEqual(flat(100, 1, 42))
  })

  test('refuses a limit that is not a whole number of pixels', () => {
    expect(() => limitSize(flat(4, 4, 0), 0)).toThrow(RangeError)
    expect(() => limitSize(flat(4, 4, 0), Number.NaN)).toThrow(RangeError)
  })
})

describe('imageBounds', () => {
  test('is the whole picture at 96 pixels to the inch', () => {
    expect(imageBounds(flat(96, 48, 255))).toEqual({ minX: 0, minY: 0, maxX: 25.4, maxY: 12.7 })
    expect(MM_PER_PIXEL).toBeCloseTo(0.264583, 6)
  })
})

describe('doubleSize', () => {
  test('gives every pixel four, blended towards its neighbours', () => {
    const { width, height, data } = doubleSize({ width: 2, height: 1, data: Uint8Array.from([0, 160]) })
    expect([width, height]).toEqual([4, 2])
    expect([...data]).toEqual([0, 40, 120, 160, 0, 40, 120, 160])
  })

  test('keeps an edge where it was', () => {
    const page = drawLines(blankPage(20, 20), [{ points: [at(0, 7.3), at(20, 7.3)], radius: 3 }])
    const column = (image: GrayImage, x: number): readonly number[] =>
      Array.from({ length: image.height }, (_, y) => image.data[y * image.width + x])
    const inkAmount = (values: readonly number[]): number => values.reduce((sum, value) => sum + 1 - value / 255, 0)
    expect(inkAmount(column(doubleSize(page), 20)) / 2).toBeCloseTo(inkAmount(column(page, 10)), 1)
  })
})
