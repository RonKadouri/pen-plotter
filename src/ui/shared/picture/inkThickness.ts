import type { GrayImage } from '../../../core/types'

type Ink = (at: number) => boolean

/** For every pixel of ink, how long the unbroken run of ink through it is: along its row, or down its column. */
function runLengths({ width, height, data }: GrayImage, isInk: Ink, isAcross: boolean): Uint16Array {
  const lengths = new Uint16Array(data.length)
  const [lines, length, next] = isAcross ? [height, width, 1] : [width, height, width]
  for (let line = 0; line < lines; line++) {
    const first = isAcross ? line * width : line
    let run = 0
    for (let i = 0; i <= length; i++) {
      const at = first + i * next
      if (i < length && isInk(at)) {
        run += 1
        continue
      }
      for (let back = 1; back <= run; back++) lengths[at - back * next] = run
      run = 0
    }
  }
  return lengths
}

/**
 * How much of the ink is at least `thickness` pixels thick, from 0 to 1. The shorter of the two runs through
 * a pixel is taken for the thickness there: a line is long one way and thin the other, a solid shape is neither.
 */
export function thickShare(image: GrayImage, isInk: Ink, thickness: number): number {
  const across = runLengths(image, isInk, true)
  const down = runLengths(image, isInk, false)
  let [ink, thick] = [0, 0]
  for (let at = 0; at < across.length; at++) {
    if (across[at] === 0) continue
    ink += 1
    if (Math.min(across[at] ?? 0, down[at] ?? 0) >= thickness) thick += 1
  }
  return ink === 0 ? 0 : thick / ink
}
