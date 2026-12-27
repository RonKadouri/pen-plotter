import { DEFAULT_PROFILE } from '../core/profile'
import type { GrayImage, Paper } from '../core/types'
import { importSvg } from '../import/svg'
import type { JobInput, Source } from './job'

/** The whole bed. */
export const BED: Paper = { width: 180, height: 180, originX: 0, originY: 0 }
/** An A6 sheet where the tool puts it. */
export const A6: Paper = { width: 105, height: 148, originX: 38, originY: 8 }

/** A square page of `size` mm with one user unit to the millimetre. */
export const svgSource = (size: number, content: string): Source => ({
  kind: 'vector',
  drawing: importSvg(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}mm" height="${size}mm" viewBox="0 0 ${size} ${size}">${content}</svg>`, 'test'),
})

/** A white picture with ink wherever `isInk` says so. */
export function pictureSource(width: number, height: number, isInk: (x: number, y: number) => boolean): Source {
  const data = Uint8Array.from({ length: width * height }, (_, i) => (isInk(i % width, Math.floor(i / width)) ? 0 : 255))
  const image: GrayImage = { width, height, data }
  return { kind: 'image', name: 'scan', image }
}

export const jobFor = (source: Source, change: Partial<JobInput> = {}): JobInput => ({
  source,
  trace: { mode: 'centerline', threshold: 128, invert: false, minSize: 4 },
  placement: { scale: 1, rotationDeg: 0, centerX: 90, centerY: 82 },
  paper: BED,
  profile: DEFAULT_PROFILE,
  hatch: null,
  dryRun: false,
  date: '2026-12-25',
  ...change,
})
