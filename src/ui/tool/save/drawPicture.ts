import { MOVE_DRAW, type Toolpath } from '../../../core/types'

const PAPER = '#fff'
const INK = '#c2410c'
/** Lines stay visible in the small picture on the printer's screen, pixels. */
const THINNEST = 1

/** The drawing on the whole bed, seen from above, as a PNG file. */
export async function drawPicture({ count, coords, kinds }: Toolpath, bed: { readonly x: number; readonly y: number }, size: number): Promise<Uint8Array> {
  const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size })
  const context = canvas.getContext('2d')
  if (!context) throw new Error('This browser cannot draw the picture of the file')
  const scale = size / Math.max(bed.x, bed.y)
  context.fillStyle = PAPER
  context.fillRect(0, 0, size, size)
  context.beginPath()
  for (let i = 0; i < count; i++) {
    if (kinds[i] !== MOVE_DRAW) continue
    const [x0, y0, x1, y1] = coords.subarray(4 * i, 4 * i + 4)
    // Up on the paper is away from you, and down in a picture.
    context.moveTo(x0 * scale, size - y0 * scale)
    context.lineTo(x1 * scale, size - y1 * scale)
  }
  context.strokeStyle = INK
  context.lineWidth = Math.max(THINNEST, scale / 2)
  context.lineCap = 'round'
  context.stroke()
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('This browser cannot save the picture of the file')
  return new Uint8Array(await blob.arrayBuffer())
}
