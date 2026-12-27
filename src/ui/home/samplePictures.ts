import { DEFAULT_PROFILE } from '../../core/profile'
import type { HatchOptions, Paper, Placement, Toolpath } from '../../core/types'
import { MM_PER_PIXEL } from '../../import/image'
import { createPlotWorker } from '../../pipeline'
import { decodePicture } from '../shared/picture/decodePicture'
import { suggestTrace } from '../shared/picture/suggestTrace'
import logoUrl from './pictures/logo.png'
import shadingUrl from './pictures/shading.jpg'
import sketchUrl from './pictures/sketch.jpg'

export const SAMPLE_IDS = ['sketch', 'logo', 'shading'] as const
export type SampleId = (typeof SAMPLE_IDS)[number]

export const SAMPLE_URLS: Readonly<Record<SampleId, string>> = { sketch: sketchUrl, logo: logoUrl, shading: shadingUrl }

/** Every sample has these proportions, in pixels. */
export const SAMPLE_WIDTH = 900
export const SAMPLE_HEIGHT = 1125

const SHEET_WIDTH = 105
/** As wide as an A6 sheet, and no taller than the picture, so the lines lie exactly on it. */
export const SAMPLE_SHEET: Paper = { width: SHEET_WIDTH, height: (SHEET_WIDTH * SAMPLE_HEIGHT) / SAMPLE_WIDTH, originX: 38, originY: 8 }

const PLACEMENT: Placement = {
  scale: SHEET_WIDTH / (SAMPLE_WIDTH * MM_PER_PIXEL),
  rotationDeg: 0,
  centerX: SAMPLE_SHEET.width / 2,
  centerY: SAMPLE_SHEET.height / 2,
}
const HATCH: HatchOptions = { angleDeg: 45, spacing: DEFAULT_PROFILE.lineWidth }

/** Reads a sample just as the tool would read a file, and returns what the pen would do. */
async function drawSample(id: SampleId): Promise<Toolpath> {
  const response = await fetch(SAMPLE_URLS[id])
  if (!response.ok) throw new Error(`The sample picture did not load: ${response.status}`)
  const image = await decodePicture(await response.blob())
  const trace = suggestTrace(image)
  const worker = createPlotWorker()
  try {
    worker.setSource({ kind: 'image', name: id, image })
    const { toolpath } = await worker.run({
      trace,
      placement: PLACEMENT,
      paper: SAMPLE_SHEET,
      profile: DEFAULT_PROFILE,
      hatch: trace.mode === 'hatch' ? HATCH : null,
      dryRun: false,
      date: '',
    })
    return toolpath
  } finally {
    worker.dispose()
  }
}

const drawn = new Map<SampleId, Promise<Toolpath>>()

/** The pen's path for a sample. Worked out once per visit; one that failed may be asked for again. */
export function samplePath(id: SampleId): Promise<Toolpath> {
  const known = drawn.get(id)
  if (known) return known
  const path = drawSample(id)
  drawn.set(id, path)
  path.catch(() => drawn.delete(id))
  return path
}
