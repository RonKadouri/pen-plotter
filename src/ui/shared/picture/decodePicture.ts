import type { GrayImage } from '../../../core/types'
import { limitSize, MAX_IMAGE_SIDE, toGray } from '../../../import/image'

/**
 * The browser may shrink very large photos to twice the size we need, which keeps memory
 * in bounds on phones. Our own averaging does the rest.
 */
const DECODED_SIDE = MAX_IMAGE_SIDE * 2

/** `sizeShare` is how much of its size in the file is left, 1 when all of it is. */
export interface DecodedPicture extends GrayImage {
  readonly sizeShare?: number
}

/** Reads a PNG or JPG into greyscale, turned the way the camera meant it. */
export async function decodePicture(file: Blob): Promise<DecodedPicture> {
  const bitmap = await createImageBitmap(file)
  try {
    const share = Math.min(1, DECODED_SIDE / Math.max(bitmap.width, bitmap.height))
    const width = Math.max(1, Math.round(bitmap.width * share))
    const height = Math.max(1, Math.round(bitmap.height * share))
    const canvas = Object.assign(document.createElement('canvas'), { width, height })
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) throw new Error('This browser cannot read pictures')
    context.imageSmoothingQuality = 'high'
    context.drawImage(bitmap, 0, 0, width, height)
    const image = limitSize(toGray(context.getImageData(0, 0, width, height).data, width, height))
    return { ...image, sizeShare: Math.max(image.width, image.height) / Math.max(bitmap.width, bitmap.height) }
  } finally {
    bitmap.close()
  }
}
