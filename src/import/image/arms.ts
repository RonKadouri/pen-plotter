import type { Point } from '../../core/types'
import { cornerMisfit, strayFromCurve } from './bend'
import type { Sample } from './probe'
import { blankStretch, relax, wavelengthOf } from './spline'
import type { Line } from './straight'
import { distanceBetween, distanceToLine, fitLine } from './straight'

/** One line as seen from the junction it runs into. */
export interface Arm {
  /** The whole line, leading away from the junction. */
  readonly samples: readonly Sample[]
  /** The line from where it is clear of the junction's blur, as far as it matters to the junction. */
  readonly clear: readonly Sample[]
  /** The start of the clear part, which shows where the line is heading. */
  readonly near: readonly Sample[]
  /** Straight line through the near part, pointing away from the junction. Null when it is too short to tell. */
  readonly aim: Line | null
}

export type Pair = readonly [Arm, Arm]

const toRadians = (degrees: number): number => (degrees * Math.PI) / 180

/** Stretch of a line, in half-widths and at least so many pixels, that shows where it is heading. */
const AIM_LENGTH = 2
const MIN_AIM_LENGTH = 4
const MIN_AIM_SAMPLES = 3
/** A straight line shows it better over a longer stretch. */
const STRAIGHT_AIM_LENGTH = 4
const MIN_STRAIGHT_AIM_LENGTH = 12
/** Straight means that no sample lies farther beside the line than this, in pixels. */
const MAX_BOW = 0.3
/** Farther from the junction than this many times the smoothing's wavelength, a line no longer influences it. */
const CONTEXT = 1.5
/** Two arms that turn less than this are one line. */
const MAX_BEND = toRadians(35)
/** Two that turn more, up to this, are one line if they fit a curve better than a corner. */
const MAX_CURVED_TURN = toRadians(80)
/** A misfit up to this shows a corner. A curve and a straight line come to about 1. */
const MAX_CORNER_MISFIT = 0.5

export function armOf(samples: readonly Sample[]): Arm {
  const first = samples.findIndex(
    (sample) => sample.weight === 1 && distanceBetween(sample, samples[0]) >= samples[0].reach,
  )
  if (first === -1) return { samples, clear: [], near: [], aim: null }
  const clear = samples.slice(first, first + Math.round(CONTEXT * wavelengthOf([samples[first]])))
  const { reach } = clear[0]
  const far = startOf(clear, Math.max(MIN_STRAIGHT_AIM_LENGTH, STRAIGHT_AIM_LENGTH * reach))
  const near = isStraight(far) ? far : startOf(clear, Math.max(MIN_AIM_LENGTH, AIM_LENGTH * reach))
  return { samples, clear, near, aim: near.length < MIN_AIM_SAMPLES ? null : fitLine(near) }
}

/** The samples up to a distance from the first, as long as all of them were measured. */
function startOf(samples: readonly Sample[], length: number): readonly Sample[] {
  const end = samples.findIndex((sample) => sample.weight < 1 || distanceBetween(sample, samples[0]) > length)
  return end === -1 ? samples : samples.slice(0, end)
}

function isStraight(samples: readonly Sample[]): boolean {
  const line = fitLine(samples)
  return samples.every((sample) => distanceToLine(sample, line) <= MAX_BOW)
}

/** Matches the arms that are one line passing through the junction, smoothest first. */
export function pairUp(arms: readonly Arm[]): readonly Pair[] {
  const candidates = arms
    .flatMap((a, i) => arms.slice(i + 1).map((b): Pair => [a, b]))
    .filter(isOneLine)
    .map((pair) => ({ pair, stray: strayFromCurve(nearSamples(pair)) }))
    .toSorted((a, b) => a.stray - b.stray)
  const pairs: Pair[] = []
  for (const { pair } of candidates) {
    if (!pairs.flat().some((arm) => pair.includes(arm))) pairs.push(pair)
  }
  return pairs
}

/** Whether a line turns sharply where it passes the junction, rather than in a curve or not at all. */
export function hasCorner(pair: Pair): boolean {
  const [a, b] = [pair[0].aim, pair[1].aim]
  return a !== null && b !== null && cornerMisfit(nearSamples(pair), a, b) <= MAX_CORNER_MISFIT
}

/** The smooth line from one arm through the junction into the other. */
export function pathThrough([a, b]: Pair): readonly Point[] {
  const samples = [...a.clear.toReversed(), ...blankStretch(a.clear[0], b.clear[0]), ...b.clear]
  return relax(samples, wavelengthOf(samples))
}

const nearSamples = ([a, b]: Pair): readonly Sample[] => [...a.near.toReversed(), ...b.near]

function isOneLine(pair: Pair): boolean {
  const [a, b] = [pair[0].aim, pair[1].aim]
  if (!a || !b) return false
  const cosine = -(a.direction.x * b.direction.x + a.direction.y * b.direction.y)
  const turn = Math.acos(Math.min(1, Math.max(-1, cosine)))
  return turn < MAX_BEND || (turn < MAX_CURVED_TURN && !hasCorner(pair))
}
