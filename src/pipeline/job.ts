import type { Bounds, Drawing, GrayImage, HatchOptions, Job, Paper, Placement, Profile, Shape, Stroke, Toolpath, Violation } from '../core/types'
import { buildGcode, calibrationStrokes, type FileInfo } from '../gcode'
import { clipStrokes, drawingArea, hatchShapes, placeShapes, shapesBounds, simplifyStrokes, tidyStrokes, type ClipResult } from '../geometry'
import { hatchTone, imageBounds, traceCenterline, traceOutline, type TraceOptions } from '../import/image'
import { orderStrokes } from '../plan'
import { checkSafety, traceToolpath } from '../validate'

export type Source =
  | { readonly kind: 'vector'; readonly drawing: Drawing }
  | { readonly kind: 'image'; readonly name: string; readonly image: GrayImage }

/** Down the middle of every line, around the edge of every shape, or lines that follow light and dark. */
export type TraceMode = 'centerline' | 'outline' | 'hatch'

export interface TraceSettings extends TraceOptions {
  readonly mode: TraceMode
}

export interface FileOptions {
  /** Every height raised, to watch the file run above the paper first. */
  readonly dryRun: boolean
  readonly date: string
}

export interface JobInput extends FileOptions {
  readonly source: Source
  /** For pictures only. */
  readonly trace: TraceSettings
  readonly placement: Placement
  readonly paper: Paper
  readonly profile: Profile
  /** Null leaves solid shapes empty. */
  readonly hatch: HatchOptions | null
}

export interface JobOutput {
  readonly gcode: string
  /** Read back from `gcode`, like the violations, so both speak of the file itself. */
  readonly toolpath: Toolpath
  readonly violations: readonly Violation[]
  /** Lines that lost ink because the pen cannot reach all of them. */
  readonly clipped: number
  /** Lines left out because they are too short to see, also after joining. */
  readonly dropped: number
  /** Only for the height test: it does not fit on the sheet, so there is no line in the file at all. */
  readonly hasNoRoom?: boolean
}

const CALIBRATION_NAME = 'Calibration'
const TONE_ANGLE = 45

/** Around the ink of a drawing, or around a whole picture. Null when there is nothing to draw. */
export const sourceBounds = (source: Source): Bounds | null =>
  source.kind === 'vector' ? shapesBounds(source.drawing.shapes) : imageBounds(source.image)

function shapesOf(source: Source, trace: TraceSettings): readonly Shape[] {
  if (source.kind === 'vector') return source.drawing.shapes
  return trace.mode === 'outline' ? traceOutline(source.image, trace) : traceCenterline(source.image, trace)
}

/** Every line of the drawing in its place on the paper, whether the pen can reach it or not. */
function linesOf({ source, trace, placement, profile, hatch }: JobInput): readonly Stroke[] {
  if (source.kind === 'image' && trace.mode === 'hatch') {
    return hatchTone(source.image, placement, hatch ?? { angleDeg: TONE_ANGLE, spacing: profile.lineWidth }, trace.invert)
  }
  const bounds = sourceBounds(source)
  if (!bounds) return []
  const placed = placeShapes(shapesOf(source, trace), bounds, placement)
  return [...placed.flatMap(({ strokes }) => strokes), ...(hatch ? hatchShapes(placed, hatch) : [])]
}

function withinReach(lines: readonly Stroke[], profile: Profile, paper: Paper): ClipResult {
  const area = drawingArea(profile, paper)
  return area ? clipStrokes(lines, area) : { strokes: [], clipped: lines.length }
}

interface FileInput extends FileOptions {
  readonly name: string
  readonly paper: Paper
  readonly profile: Profile
  readonly isHeightTest?: boolean
}

type Writer = (job: Job, info: FileInfo) => string

/** Writes the file, then reads it as the printer would. Name every field: one that slips in could choose the rules of the height test. */
export function writeFile(strokes: readonly Stroke[], input: FileInput, write: Writer = buildGcode): Omit<JobOutput, 'clipped' | 'dropped'> {
  const { name, paper, profile, dryRun, date, isHeightTest = false } = input
  // The header tells the time the file itself takes, which is known once it is written. Nothing else in it differs.
  const writeWith = (seconds: number): string => write({ paper, strokes, profile }, { name, date, dryRun, seconds })
  const toolpath = traceToolpath(writeWith(0), profile, isHeightTest)
  const gcode = writeWith(toolpath.stats.seconds)
  return { gcode, toolpath, violations: checkSafety(gcode, { profile, paper, isHeightTest }) }
}

/** From a drawing to a checked file, in the order of the specification's steps. */
export function processJob(input: JobInput): JobOutput {
  const { source, profile, paper, dryRun, date } = input
  const { strokes, clipped } = withinReach(linesOf(input), profile, paper)
  const { strokes: visible, dropped } = tidyStrokes(strokes)
  const name = source.kind === 'vector' ? source.drawing.name : source.name
  return { ...writeFile(orderStrokes(simplifyStrokes(visible)), { name, paper, profile, dryRun, date }), clipped, dropped }
}

/** A dot in the middle of what the pen can reach, then a square around it. The dot is drawn first, to be watched. */
export function calibrationJob(paper: Paper, profile: Profile, { dryRun, date }: FileOptions): JobOutput {
  const { minX, minY, maxX, maxY } = drawingArea(profile, paper) ?? { minX: 0, minY: 0, maxX: paper.width, maxY: paper.height }
  const { strokes, clipped } = withinReach(calibrationStrokes({ x: (minX + maxX) / 2, y: (minY + maxY) / 2 }), profile, paper)
  return { ...writeFile(strokes, { name: CALIBRATION_NAME, paper, profile, dryRun, date }), clipped, dropped: 0 }
}
