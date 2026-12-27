import type { Point } from '../../core/types'
import { cornerMisfit } from './bend'
import type { Sample } from './probe'
import type { Line, StretchFitter } from './straight'
import { distanceBetween, meetingPoint, stretchFitter } from './straight'

export interface Corner {
  /** The sample nearest to the corner. */
  readonly index: number
  /** Where the corner really is: the sample itself has cut it. */
  readonly point: Point
}

const toRadians = (degrees: number): number => (degrees * Math.PI) / 180

/** A line that turns less than this is a bend and is left to the smoothing. */
const MIN_TURN = toRadians(35)
/** Stretch on either side, in half-widths and at least so many samples, that shows a direction. */
const ARM_LENGTH = 2
const MIN_ARM_SAMPLES = 5
/** The stretch between the arms is a half-width each way, but never less than this many samples. */
const MIN_GAP = 2
/** Two straight arms must explain the samples at least twice as well as one smooth curve does. */
const MAX_MISFIT = 0.5

/** A row of samples with everything needed to look for corners in it. */
interface Track {
  readonly samples: readonly Sample[]
  readonly isClosed: boolean
  readonly fit: StretchFitter
}

/** The two directions at a sample, judged from clean stretches a half-width away on both sides. */
interface Arms {
  readonly before: Line
  readonly after: Line
  /** Angle between them, in radians. */
  readonly turn: number
}

/** Finds the places where a line turns sharply. `isClosed` lets corners lie across the seam. */
export function findCorners(samples: readonly Sample[], isClosed: boolean): readonly Corner[] {
  const fit = stretchFitter(samples, (i) => samples[i].weight >= 1, MIN_ARM_SAMPLES, isClosed)
  const track: Track = { samples, isClosed, fit }
  const turns = Float64Array.from(samples, (_, i) => armsAt(track, i)?.turn ?? 0)
  const corners: Corner[] = []
  for (const peak of peaksOf(turns, track)) {
    const corner = cornerNear(track, peak)
    if (!corner) continue
    const room = armLength(samples[corner.index])
    const isTaken = corners.some(({ index }) => stepsBetween(index, corner.index, track) < room)
    if (!isTaken) corners.push(corner)
  }
  return corners.toSorted((a, b) => a.index - b.index)
}

const armLength = ({ reach }: Sample): number => Math.max(MIN_ARM_SAMPLES, Math.round(ARM_LENGTH * reach))

const gapAt = ({ reach }: Sample): number => Math.max(MIN_GAP, Math.round(reach))

function armsAt({ samples, isClosed, fit }: Track, index: number): Arms | null {
  const gap = gapAt(samples[index])
  const length = armLength(samples[index])
  if (isClosed && samples.length < 2 * (gap + length)) return null
  const before = fit(index - gap - length, index - gap)
  const after = fit(index + gap, index + gap + length)
  if (!before || !after) return null
  const cosine = before.direction.x * after.direction.x + before.direction.y * after.direction.y
  return { before, after, turn: Math.acos(Math.min(1, Math.max(-1, cosine))) }
}

/** The samples where the line turns more than anywhere nearby, sharpest first. */
function peaksOf(turns: Float64Array, track: Track): readonly number[] {
  const isPeak = (i: number): boolean => {
    if (turns[i] < MIN_TURN) return false
    const gap = gapAt(track.samples[i])
    return numbersAround(i, gap, track).every((j) => turns[j] < turns[i] || (turns[j] === turns[i] && j >= i))
  }
  return track.samples.flatMap((_, i) => (isPeak(i) ? [i] : [])).toSorted((a, b) => turns[b] - turns[a] || a - b)
}

/** The corner a peak belongs to, unless the line merely curves there. */
function cornerNear(track: Track, peak: number): Corner | null {
  const { samples } = track
  const rough = armsAt(track, peak)
  if (!rough) return null
  // The line turns about as much anywhere near a corner. Close to the corner itself the arms fit best.
  const center = nearestSample(track, meetingPoint([rough.before, rough.after], samples[peak]), peak)
  const fits = numbersAround(center, MIN_GAP, track).flatMap((index) => cornerAt(track, index) ?? [])
  if (fits.length === 0) return null
  const { point } = fits.reduce((best, fit) => (fit.misfit < best.misfit ? fit : best))
  return { index: nearestSample(track, point, center), point }
}

function cornerAt(track: Track, index: number): { readonly point: Point; readonly misfit: number } | null {
  const { samples } = track
  const arms = armsAt(track, index)
  if (!arms || arms.turn < MIN_TURN) return null
  const around = numbersAround(index, gapAt(samples[index]) + armLength(samples[index]), track)
  const measured = around.map((i) => samples[i]).filter(({ weight }) => weight >= 1)
  const misfit = cornerMisfit(measured, arms.before, arms.after)
  if (misfit > MAX_MISFIT) return null
  return { point: meetingPoint([arms.before, arms.after], samples[index]), misfit }
}

function nearestSample(track: Track, point: Point, start: number): number {
  const { samples } = track
  return numbersAround(start, gapAt(samples[start]) + 1, track).reduce((best, i) =>
    distanceBetween(samples[i], point) < distanceBetween(samples[best], point) ? i : best,
  )
}

function stepsBetween(a: number, b: number, { samples, isClosed }: Track): number {
  const steps = Math.abs(a - b)
  return isClosed ? Math.min(steps, samples.length - steps) : steps
}

/** Sample numbers up to `reach` away, wrapped around a closed line or cut off at the ends of an open one. */
function numbersAround(index: number, reach: number, { samples, isClosed }: Track): readonly number[] {
  const count = samples.length
  const numbers = Array.from({ length: 2 * reach + 1 }, (_, i) => index - reach + i)
  return isClosed ? numbers.map((i) => ((i % count) + count) % count) : numbers.filter((i) => i >= 0 && i < count)
}
