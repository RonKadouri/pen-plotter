import type { Bounds, GrayImage } from '../../core/types'

/** Longest side, in pixels, that is still worth tracing. Larger pictures are averaged down first. */
export const MAX_IMAGE_SIDE = 2000
/** A picture has no size of its own, so it gets the size a browser would show it at: 96 pixels to the inch. */
export const MM_PER_PIXEL = 25.4 / 96

const WHITE = 255
const RGBA_CHANNELS = 4
/** Rec. 709 weights: how bright pure red, green and blue look next to each other. */
const RED_WEIGHT = 0.2126
const GREEN_WEIGHT = 0.7152
const BLUE_WEIGHT = 0.0722

const isPixelCount = (value: number): boolean => Number.isInteger(value) && value > 0

/** Everything below indexes `data` by `width`, so a mismatch would quietly trace nonsense. */
export function checkImage({ width, height, data }: GrayImage): void {
  if (!isPixelCount(width) || !isPixelCount(height)) {
    throw new RangeError(`Picture size must be whole pixels, got ${width} x ${height}`)
  }
  if (data.length !== width * height) {
    throw new RangeError(`Expected ${width * height} pixels, got ${data.length}`)
  }
}

export function toGray(rgba: Uint8ClampedArray, width: number, height: number): GrayImage {
  if (rgba.length !== width * height * RGBA_CHANNELS) {
    throw new RangeError(`Expected ${width} x ${height} RGBA pixels, got ${rgba.length} values`)
  }
  const data = new Uint8Array(width * height)
  for (let i = 0; i < data.length; i++) {
    const at = i * RGBA_CHANNELS
    const luma = RED_WEIGHT * rgba[at] + GREEN_WEIGHT * rgba[at + 1] + BLUE_WEIGHT * rgba[at + 2]
    const opacity = rgba[at + 3] / WHITE
    data[i] = Math.round(luma * opacity + WHITE * (1 - opacity))
  }
  const image = { width, height, data }
  checkImage(image)
  return image
}

export function limitSize(image: GrayImage, maxSide: number = MAX_IMAGE_SIDE): GrayImage {
  checkImage(image)
  if (!isPixelCount(maxSide)) throw new RangeError(`The longest side must be whole pixels, got ${maxSide}`)
  const longest = Math.max(image.width, image.height)
  if (longest <= maxSide) return image

  const width = Math.max(1, Math.round((image.width * maxSide) / longest))
  const height = Math.max(1, Math.round((image.height * maxSide) / longest))
  const narrowed = shrinkAndTurn(image.data, image.width, image.height, width)
  const shrunk = shrinkAndTurn(narrowed, image.height, width, height)
  return { width, height, data: Uint8Array.from(shrunk, Math.round) }
}

/** Four pixels for each one, blended with the nearest neighbours in the ratio 9 : 3 : 3 : 1. */
export function doubleSize({ width, height, data }: GrayImage): GrayImage {
  const doubled = new Uint8Array(4 * data.length)
  for (let y = 0; y < 2 * height; y++) {
    const row = (y >> 1) * width
    const besideRow = Math.min(height - 1, Math.max(0, (y >> 1) + (y % 2 === 0 ? -1 : 1))) * width
    for (let x = 0; x < 2 * width; x++) {
      const column = x >> 1
      const besideColumn = Math.min(width - 1, Math.max(0, column + (x % 2 === 0 ? -1 : 1)))
      const near = 3 * data[row + column] + data[row + besideColumn]
      const far = 3 * data[besideRow + column] + data[besideRow + besideColumn]
      doubled[2 * y * width + x] = Math.round((3 * near + far) / 16)
    }
  }
  return { width: 2 * width, height: 2 * height, data: doubled }
}

/** The whole picture, ink or not, so that a new threshold never moves or resizes the drawing. */
export function imageBounds(image: GrayImage): Bounds {
  checkImage(image)
  return { minX: 0, minY: 0, maxX: image.width * MM_PER_PIXEL, maxY: image.height * MM_PER_PIXEL }
}

/** Averages every row down to `newWidth` cells and swaps rows with columns, so doing it twice does both directions. */
function shrinkAndTurn(source: ArrayLike<number>, width: number, height: number, newWidth: number): Float32Array {
  const turned = new Float32Array(newWidth * height)
  const step = width / newWidth
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < newWidth; x++) {
      const end = Math.min(width, (x + 1) * step)
      turned[x * height + y] = averageBetween(source, y * width, x * step, end)
    }
  }
  return turned
}

/** Mean of a row between two fractional positions. Cells that are only partly covered count in part. */
function averageBetween(source: ArrayLike<number>, rowStart: number, from: number, to: number): number {
  const last = Math.ceil(to) - 1
  let sum = 0
  for (let x = Math.floor(from); x <= last; x++) {
    sum += source[rowStart + x] * (Math.min(x + 1, to) - Math.max(x, from))
  }
  return sum / (to - from)
}
