import type { GrayImage } from '../../../core/types'
import { autoThreshold } from '../../../import/image'
import type { TraceMode, TraceSettings } from '../../../pipeline'
import { thickShare } from './inkThickness'

/** For a picture that has not been looked at yet. */
export const FIRST_TRACE: TraceSettings = { mode: 'centerline', threshold: 128, invert: false, minSize: 4 }

const TONES = 256
/** The darkest and lightest tones that count, as a share of the picture. Fewer pixels than this are noise. */
const END_SHARE = 0.001
/** With less than this between dark and light there is nothing but paper. */
const LEAST_CONTRAST = 40
/** Tones between these two points on the way from dark to light are neither ink nor paper. */
const MIDDLE_FROM = 0.3
const MIDDLE_TO = 0.65
/** Neighbours this close in tone belong to one surface. The soft edge of a line is much steeper. */
const SURFACE_STEP = 16
/** A photo has surfaces in the middle tones. Drawings and logos have next to none. */
const PHOTO_SHARE = 0.05
/** Line drawings leave most of the sheet empty. */
const SOLID_SHARE = 0.2
/** Ink this thick, as a share of the picture's shorter side, is a shape and not a line. A marker on a small sheet is half of it. */
const SHAPE_THICKNESS = 0.04
/** In a tiny picture every line is a large share of it, so a shape has to have this many pixels as well. */
const LEAST_SHAPE_PIXELS = 10
/** So much of the ink has to be thick: a sketch may have a solid eye, and a logo thin lettering. */
const THICK_SHARE = 0.5

const countTones = ({ data }: GrayImage): readonly number[] => {
  const counts = new Array<number>(TONES).fill(0)
  for (const tone of data) counts[tone] = (counts[tone] ?? 0) + 1
  return counts
}

/** The first tone, going through `tones` in order, by which `pixels` have been passed. */
function toneAfter(counts: readonly number[], tones: readonly number[], pixels: number): number {
  let passed = 0
  return tones.find((tone) => (passed += counts[tone] ?? 0) >= pixels) ?? 0
}

/** How much of the picture is smooth and of a middle tone. */
function middleShare({ width, height, data }: GrayImage, counts: readonly number[]): number {
  const upwards = counts.map((_, tone) => tone)
  const enough = Math.max(1, data.length * END_SHARE)
  const dark = toneAfter(counts, upwards, enough)
  const light = toneAfter(counts, upwards.toReversed(), enough)
  if (light - dark < LEAST_CONTRAST) return 0
  const [from, to] = [dark + (light - dark) * MIDDLE_FROM, dark + (light - dark) * MIDDLE_TO]

  let smooth = 0
  for (let y = 0; y < height - 1; y++) {
    for (let x = 0; x < width - 1; x++) {
      const at = y * width + x
      const tone = data[at] ?? 0
      if (tone < from || tone > to) continue
      const [right = 0, below = 0] = [data[at + 1], data[at + width]]
      if (Math.abs(tone - right) <= SURFACE_STEP && Math.abs(tone - below) <= SURFACE_STEP) smooth += 1
    }
  }
  return smooth / Math.max(1, data.length)
}

/** Whether the picture's outermost pixels are mostly ink, which makes them the ground. */
function hasDarkGround({ width, height, data }: GrayImage, threshold: number): boolean {
  const rows = [0, height - 1].flatMap((y) => Array.from({ length: width }, (_, x) => y * width + x))
  const columns = [0, width - 1].flatMap((x) => Array.from({ length: height }, (_, y) => y * width + x))
  const border = [...rows, ...columns]
  return border.filter((i) => (data[i] ?? TONES) < threshold).length > border.length / 2
}

/** Whether the ink is made of shapes to go around, not of lines to follow. */
function isSolid(image: GrayImage, isInk: (at: number) => boolean): boolean {
  const { width, height, data } = image
  const ink = data.reduce((sum, _, at) => sum + (isInk(at) ? 1 : 0), 0)
  if (ink / Math.max(1, data.length) > SOLID_SHARE) return true
  return thickShare(image, isInk, Math.max(LEAST_SHAPE_PIXELS, Math.min(width, height) * SHAPE_THICKNESS)) > THICK_SHARE
}

/** A first guess at what the picture is and how to read it. Every part of it can be changed in the panel. */
export function suggestTrace(image: GrayImage): TraceSettings {
  const threshold = autoThreshold(image)
  const counts = countTones(image)
  if (middleShare(image, counts) > PHOTO_SHARE) return { ...FIRST_TRACE, mode: 'hatch', threshold }

  const invert = hasDarkGround(image, threshold)
  const isInk = (at: number): boolean => (image.data[at] ?? TONES) < threshold !== invert
  const mode: TraceMode = isSolid(image, isInk) ? 'outline' : 'centerline'
  return { ...FIRST_TRACE, mode, threshold, invert }
}
